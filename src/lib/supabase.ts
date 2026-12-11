import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'
import { env } from './env'

export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    flowType: 'pkce', persistSession: true, detectSessionInUrl: true,
    // Connexion par empreinte digitale / Face ID (passkeys, bêta Supabase)
    experimental: { passkey: true },
  },
})

/** Renvoie les données ou lève l'erreur Supabase */
export async function unwrap<R extends { data: unknown; error: { message: string } | null }>(
  request: PromiseLike<R>,
): Promise<NonNullable<R['data']>> {
  const { data, error } = await request
  if (error) throw new Error(error.message)
  return data as NonNullable<R['data']>
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Une erreur est survenue'
