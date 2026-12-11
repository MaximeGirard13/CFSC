// Connexion du compte Footbar (OAuth 2.0 avec PKCE) : l'appli ne voit jamais le secret ni les jetons,
// tout passe par la fonction Edge « footbar ».
import { env } from '@/lib/env'
import { supabase } from '@/lib/supabase'

const VERIFIER_KEY = 'fdm.footbar.verifier'
const STATE_KEY = 'fdm.footbar.state'

/** Adresse de retour déclarée dans l'application Footbar */
export const footbarRedirectUri = () => `${window.location.origin}/stats`

export const footbarConfigured = () => env.footbarClientId !== ''

/** Séance Footbar : seuls les champs affichés (valeurs en unités internationales : m, s, m/s) */
export type FootbarSession = {
  id: number; start_date: string; stop_date: string; title: string | null; match_type: string
  duration: number | null; playing_time: number | null; distance: number | null
  sprint_speed: number | null; sprint_count: number | null; hsr_plus: number | null
  acceleration_count: number | null; deceleration_count: number | null
  footbar_load: number | null; rpe: number | null
  pass_count: number | null; shot_count: number | null; shot_speed: number | null
  goals_scored: number | null; assists_delivered: number | null
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const randomString = (length: number) => base64Url(crypto.getRandomValues(new Uint8Array(length)))

/** Envoie le joueur sur la page de consentement Footbar */
export async function startFootbarAuth() {
  const verifier = randomString(48)
  const state = randomString(16)
  const challenge = base64Url(new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
  ))
  sessionStorage.setItem(VERIFIER_KEY, verifier)
  sessionStorage.setItem(STATE_KEY, state)
  const url = new URL('https://api.footbar.com/oauth/authorize/')
  url.search = new URLSearchParams({
    response_type: 'code', client_id: env.footbarClientId, redirect_uri: footbarRedirectUri(),
    code_challenge: challenge, code_challenge_method: 'S256', state,
  }).toString()
  window.location.assign(url.toString())
}

async function call<T>(body: Record<string, string>) {
  const { data, error } = await supabase.functions.invoke<T & { error?: string }>('footbar', { body })
  if (error) {
    // La réponse d'erreur de la fonction contient un code lisible
    const response = (error as { context?: Response }).context
    const detail = response ? await response.json().catch(() => null) : null
    throw new Error(MESSAGES[detail?.error as string] ?? 'Footbar est momentanément indisponible, réessaie plus tard.')
  }
  return data as T
}

const MESSAGES: Record<string, string> = {
  authorization_failed: 'Footbar a refusé la connexion : recommence en cliquant sur « Connecter mon compte Footbar ».',
  revoked: 'L’accès à ton compte Footbar a été retiré : reconnecte-toi.',
  rate_limited: 'Footbar reçoit trop de demandes pour le moment : réessaie dans quelques minutes.',
  not_connected: 'Ton compte Footbar n’est pas connecté.',
}

/** Au retour de Footbar : échange le code contre l'accès. Renvoie false s'il n'y a rien à finaliser. */
export async function completeFootbarAuth(params: URLSearchParams) {
  const code = params.get('code')
  if (!code) return false
  const verifier = sessionStorage.getItem(VERIFIER_KEY)
  const expected = sessionStorage.getItem(STATE_KEY)
  sessionStorage.removeItem(VERIFIER_KEY)
  sessionStorage.removeItem(STATE_KEY)
  if (!verifier || !expected || params.get('state') !== expected) {
    throw new Error('Cette connexion ne correspond à aucune demande en cours : recommence.')
  }
  await call({ action: 'connect', code, code_verifier: verifier, redirect_uri: footbarRedirectUri() })
  return true
}

/** Cherche (ou relit) la séance Footbar du joueur pour ce match */
export const syncFootbarSession = (matchId: string) =>
  call<{ session: FootbarSession | null; seen?: number; throttled?: boolean }>({ action: 'sync', match_id: matchId })

export async function disconnectFootbar() {
  const { error } = await supabase.rpc('disconnect_footbar')
  if (error) throw new Error(error.message)
}
