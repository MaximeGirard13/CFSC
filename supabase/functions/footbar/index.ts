// Fonction Edge Supabase : relie un joueur à son compte Footbar et récupère la séance d'un match.
// Appelée par l'appli avec la session de l'utilisateur (« Verify JWT » activé, c'est le réglage par défaut).
//
// Secrets à définir (Supabase > Edge Functions > Secrets) :
//   FOOTBAR_CLIENT_ID, FOOTBAR_CLIENT_SECRET (fournis par developers.footbar.com),
//   FOOTBAR_TOKEN_KEY (clé de chiffrement des jetons : 32 octets en base64)
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.
//
// Quota gratuit Footbar : 100 requêtes par semaine pour toute l'appli. Chaque recherche de séance en coûte 2
// (liste + détail) : le résultat est donc conservé, et une nouvelle recherche n'est faite qu'au bout de 2 minutes.

import { createClient } from 'npm:@supabase/supabase-js@2'

const API = 'https://api.footbar.com'
const MIN_DELAY_MS = 2 * 60_000
const WINDOW_MARGIN_MS = 3 * 3600_000
const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// --- Chiffrement des jetons (AES-GCM) : jamais stockés en clair ---
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const cryptoKey = () =>
  crypto.subtle.importKey('raw', fromBase64(Deno.env.get('FOOTBAR_TOKEN_KEY')!), 'AES-GCM', false, ['encrypt', 'decrypt'])

type Tokens = { access_token: string; refresh_token: string; expires_at: number }

async function seal(tokens: Tokens) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = new TextEncoder().encode(JSON.stringify(tokens))
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(), data))
  return `${toBase64(iv)}.${toBase64(cipher)}`
}

async function open(sealed: string): Promise<Tokens> {
  const [iv, cipher] = sealed.split('.')
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, await cryptoKey(), fromBase64(cipher))
  return JSON.parse(new TextDecoder().decode(plain))
}

// --- API Footbar ---
async function tokenRequest(params: Record<string, string>) {
  const response = await fetch(`${API}/oauth/token/`, {
    method: 'POST',
    body: new URLSearchParams({
      ...params,
      client_id: Deno.env.get('FOOTBAR_CLIENT_ID')!,
      client_secret: Deno.env.get('FOOTBAR_CLIENT_SECRET')!,
    }),
  })
  return { ok: response.ok, status: response.status, json: response.ok ? await response.json() : null }
}

const toTokens = (json: { access_token: string; refresh_token: string; expires_in: number }): Tokens => ({
  access_token: json.access_token,
  refresh_token: json.refresh_token,
  expires_at: Date.now() / 1000 + json.expires_in,
})

class Revoked extends Error {}
class RateLimited extends Error {}

/** Jeton d'accès valide : renouvelé si besoin (l'ancien jeton de renouvellement ne sert qu'une fois) */
async function freshAccessToken(userId: string, sealed: string) {
  const tokens = await open(sealed)
  if (Date.now() / 1000 < tokens.expires_at - 60) return tokens.access_token
  const refreshed = await tokenRequest({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token })
  if (!refreshed.ok) {
    if (refreshed.status === 429) throw new RateLimited()
    throw new Revoked()
  }
  const next = toTokens(refreshed.json)
  await supabase.from('footbar_connections').update({ tokens_enc: await seal(next) }).eq('user_id', userId)
  return next.access_token
}

async function footbarGet(token: string, path: string) {
  const response = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } })
  if (response.status === 429 || response.status === 503) throw new RateLimited()
  if (response.status === 401) throw new Revoked()
  if (!response.ok) throw new Error(`Footbar ${response.status}`)
  return await response.json()
}

const isoUtc = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')

type SessionSummary = {
  id: number; start_date: string; stop_date: string | null; match_type: string; duration: number | null
}

/** La séance qui recouvre le plus le créneau du match (fin déduite de la durée si Footbar ne la donne pas) */
function bestSession(sessions: SessionSummary[], from: number, to: number) {
  let best: SessionSummary | null = null
  let bestOverlap = 60_000
  for (const s of sessions) {
    const start = Date.parse(s.start_date)
    const stop = s.stop_date ? Date.parse(s.stop_date) : start + (s.duration ?? 0) * 1000
    const overlap = Math.min(stop, to) - Math.max(start, from)
    if (overlap > bestOverlap) { best = s; bestOverlap = overlap }
  }
  return best
}

// --- Actions ---
async function connect(userId: string, body: Record<string, string>) {
  const { code, code_verifier, redirect_uri } = body
  if (!code || !code_verifier || !redirect_uri) return reply({ error: 'bad_request' }, 400)
  const result = await tokenRequest({ grant_type: 'authorization_code', code, code_verifier, redirect_uri })
  if (!result.ok) return reply({ error: 'authorization_failed' }, 400)
  const { error } = await supabase.from('footbar_connections').upsert({
    user_id: userId,
    footbar_user_id: String(result.json.user?.id ?? ''),
    tokens_enc: await seal(toTokens(result.json)),
    connected_at: new Date().toISOString(),
    last_sync_at: null,
  })
  return error ? reply({ error: 'storage_failed' }, 500) : reply({ connected: true })
}

async function sync(userId: string, matchId: string) {
  const { data: match } = await supabase
    .from('matches').select('id, group_id, scheduled_at, duration_min').eq('id', matchId).single()
  if (!match) return reply({ error: 'match_not_found' }, 404)
  const { data: member } = await supabase
    .from('players').select('id').eq('group_id', match.group_id).eq('user_id', userId)
    .is('deleted_at', null).is('anonymized_at', null).maybeSingle()
  if (!member) return reply({ error: 'forbidden' }, 403)

  const { data: connection } = await supabase
    .from('footbar_connections').select('tokens_enc, last_sync_at').eq('user_id', userId).maybeSingle()
  if (!connection) return reply({ error: 'not_connected' }, 400)

  const { data: cached } = await supabase
    .from('footbar_sessions').select('data').eq('user_id', userId).eq('match_id', matchId).maybeSingle()
  const recent = connection.last_sync_at && Date.now() - Date.parse(connection.last_sync_at) < MIN_DELAY_MS
  if (cached) return reply({ session: cached.data, cached: true })
  if (recent) return reply({ session: null, throttled: true })

  try {
    const token = await freshAccessToken(userId, connection.tokens_enc)
    const start = Date.parse(match.scheduled_at)
    const end = start + match.duration_min * 60_000
    const list = await footbarGet(
      token,
      `/v2/session/list/?start_date_after=${encodeURIComponent(isoUtc(start - WINDOW_MARGIN_MS))}` +
        `&start_date_before=${encodeURIComponent(isoUtc(end + WINDOW_MARGIN_MS))}`,
    )
    await supabase.from('footbar_connections').update({ last_sync_at: new Date().toISOString() }).eq('user_id', userId)
    const sessions: SessionSummary[] = list.results ?? []
    console.log(`Footbar : ${sessions.length} séance(s) dans la fenêtre du match ${matchId}`)
    const found = bestSession(sessions, start, end)
    // « seen » : combien de séances Footbar a renvoyées autour du match (pour expliquer l'absence de résultat)
    if (!found) return reply({ session: null, seen: sessions.length })

    const detail = await footbarGet(token, `/v2/session/detail/?id=${found.id}`)
    const session = Array.isArray(detail.results) ? detail.results[0] : detail
    await supabase.from('footbar_sessions').upsert({
      user_id: userId, session_id: found.id, match_id: matchId,
      start_date: found.start_date, data: session, fetched_at: new Date().toISOString(),
    })
    return reply({ session })
  } catch (error) {
    if (error instanceof Revoked) {
      await supabase.from('footbar_connections').delete().eq('user_id', userId)
      return reply({ error: 'revoked' }, 401)
    }
    if (error instanceof RateLimited) return reply({ error: 'rate_limited' }, 429)
    console.error(error)
    return reply({ error: 'footbar_unavailable' }, 502)
  }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const jwt = request.headers.get('Authorization')?.replace('Bearer ', '')
  const { data } = await supabase.auth.getUser(jwt)
  if (!data.user) return reply({ error: 'unauthorized' }, 401)

  const body = await request.json().catch(() => ({}))
  if (body.action === 'connect') return connect(data.user.id, body)
  if (body.action === 'sync' && typeof body.match_id === 'string') return sync(data.user.id, body.match_id)
  return reply({ error: 'bad_request' }, 400)
})
