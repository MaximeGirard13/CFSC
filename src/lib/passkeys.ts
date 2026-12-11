// Connexion par empreinte digitale / Face ID (passkeys Supabase, fonctionnalité bêta)
import { supabase } from './supabase'

export const passkeysSupported = () =>
  typeof window !== 'undefined' && 'PublicKeyCredential' in window && window.isSecureContext

const MESSAGES: Record<string, string> = {
  passkey_disabled: 'La connexion par empreinte n’est pas encore activée sur le serveur.',
  too_many_passkeys: 'Nombre maximum d’appareils atteint : supprimes-en un d’abord.',
  webauthn_credential_exists: 'Cet appareil est déjà enregistré.',
  webauthn_credential_not_found: 'Aucune empreinte enregistrée pour ce compte sur cet appareil.',
  webauthn_challenge_expired: 'Délai dépassé, réessaie.',
  webauthn_verification_failed: 'Vérification impossible, réessaie.',
  email_not_confirmed: 'Confirme d’abord ton adresse email.',
}

/** Message lisible ; null si l'utilisateur a simplement annulé */
function friendly(error: { message: string; code?: string; name?: string }) {
  const code = error.code ?? ''
  if (code === 'ERROR_CEREMONY_ABORTED' || error.name === 'NotAllowedError' || /abort|cancel|not allowed/i.test(error.message)) {
    return null
  }
  return MESSAGES[code] ?? error.message
}

async function call<T>(request: Promise<{ data: T; error: { message: string; code?: string } | null }>) {
  const { data, error } = await request
  if (error) {
    const message = friendly(error)
    throw new Error(message ?? 'Opération annulée')
  }
  return data
}

export const signInWithPasskey = () => call(supabase.auth.signInWithPasskey())
export const registerPasskey = () => call(supabase.auth.registerPasskey())
export const listPasskeys = () => call(supabase.auth.passkey.list())
export const deletePasskey = (passkeyId: string) => call(supabase.auth.passkey.delete({ passkeyId }))
