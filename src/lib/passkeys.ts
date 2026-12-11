// Connexion par empreinte digitale / Face ID (passkeys Supabase, fonctionnalité bêta)
import { supabase } from './supabase'

/** Téléphone ou tablette (iPadOS se présente comme un Mac, mais avec un écran tactile) */
const isMobileDevice = () =>
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/** L'empreinte n'est proposée que sur téléphone ou tablette, jamais sur ordinateur */
export const passkeysSupported = () =>
  typeof window !== 'undefined' && 'PublicKeyCredential' in window && window.isSecureContext && isMobileDevice()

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

// Le navigateur ne dit pas si une empreinte existe sur l'appareil : on s'en souvient à l'enregistrement ou à la connexion
const FLAG = 'fdm.passkey'
export const passkeyOnThisDevice = () => localStorage.getItem(FLAG) === '1'

export async function signInWithPasskey() {
  const data = await call(supabase.auth.signInWithPasskey())
  localStorage.setItem(FLAG, '1')
  return data
}

export async function registerPasskey() {
  try {
    const data = await call(supabase.auth.registerPasskey())
    localStorage.setItem(FLAG, '1')
    return data
  } catch (error) {
    if (error instanceof Error && error.message === MESSAGES.webauthn_credential_exists) {
      localStorage.setItem(FLAG, '1')
    }
    throw error
  }
}

export async function listPasskeys() {
  const list = await call(supabase.auth.passkey.list())
  // Plus aucune empreinte sur le compte : celle de cet appareil n'existe donc plus
  if (Array.isArray(list) && list.length === 0) localStorage.removeItem(FLAG)
  return list
}

export async function deletePasskey(passkeyId: string) {
  const data = await call(supabase.auth.passkey.delete({ passkeyId }))
  // On ne sait pas laquelle était celle de cet appareil : le bouton réapparaît, et un second
  // enregistrement sur un appareil déjà configuré le signale (« déjà enregistré »)
  localStorage.removeItem(FLAG)
  return data
}
