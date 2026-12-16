// Exécute les migrations dans un Postgres embarqué (PGlite) et vérifie les règles de sécurité.
import { readFileSync, readdirSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { scenarios } from './sql-scenarios.mjs'

// Horloge figée : les scénarios dépendent du jour et de l'heure (ouverture des dispos, semaine en cours,
// coup d'envoi du mercredi…). On démarre donc toujours au même instant, quel que soit le jour réel :
// un mardi matin à Paris, loin du match. L'horloge avance ensuite normalement (décalage fixe).
// SQL_TEST_NOW=<date ISO> permet de rejouer les scénarios à un autre instant.
const FIXED_NOW = Date.parse(process.env.SQL_TEST_NOW ?? '2026-12-15T09:00:00+01:00')
if (Number.isNaN(FIXED_NOW)) throw new Error(`SQL_TEST_NOW invalide : ${process.env.SQL_TEST_NOW}`)
const realNow = Date.now
const offset = FIXED_NOW - realNow()
Date.now = () => realNow() + offset // PGlite (WASM) lit l'heure via Date.now : now() suit ce décalage

const db = new PGlite()
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

// Simule ce que Supabase fournit d'office
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text,
    email_confirmed_at timestamptz, raw_user_meta_data jsonb, created_at timestamptz default now(),
    last_sign_in_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
  create publication supabase_realtime;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)] $$;
  grant usage on schema storage to anon, authenticated;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
`)

const dir = '../supabase/migrations/'
for (const file of readdirSync(new URL(dir, import.meta.url)).sort()) {
  await db.exec(read(dir + file)).catch((e) => {
    throw new Error(`${file}: ${e.message}`)
  })
}
// À partir de la 064, chaque migration s'inscrit dans le registre (l'appli prévient si la base est en retard)
for (const file of readdirSync(new URL(dir, import.meta.url)).sort()) {
  const n = Number(file.slice(0, 3))
  if (n >= 64 && !read(dir + file).includes(`select private.record_migration(${n});`)) {
    throw new Error(`${file} : ajoute « select private.record_migration(${n}); » à la fin`)
  }
}
await db.exec(read('../supabase/seed.sql'))
await db.exec(read('../supabase/seed.sql')) // idempotence

let failures = 0
const t = {
  db,
  async as(userId, sql, params) {
    await db.exec(`set request.jwt.claim.sub = '${userId}'; set role authenticated;`)
    try {
      return (await db.query(sql, params)).rows
    } finally {
      await db.exec(`reset role; reset request.jwt.claim.sub;`)
    }
  },
  async admin(sql, params) {
    return (await db.query(sql, params)).rows
  },
  check(label, ok) {
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`)
    if (!ok) failures++
  },
  async rejects(label, userId, sql, params) {
    try {
      await this.as(userId, sql, params)
      this.check(`${label} (aurait dû être refusé)`, false)
    } catch {
      this.check(label, true)
    }
  },
}

await scenarios(t)
console.log(failures ? `\n${failures} échec(s)` : '\nTous les scénarios SQL passent')
process.exit(failures ? 1 : 0)
