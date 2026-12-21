/** Messages de Supabase Auth traduits pour les écrans de connexion */
const MESSAGES: Record<string, string> = {
  otp_expired: 'Code incorrect ou expiré. Vérifie le code du dernier email reçu, ou demande un nouvel email.',
  invalid_credentials: 'Email ou mot de passe incorrect.',
  email_not_confirmed: 'Adresse pas encore confirmée : saisis le code reçu par email.',
  over_email_send_rate_limit: 'Un email vient déjà de partir. Attends une minute avant d’en demander un autre.',
  over_request_rate_limit: 'Trop d’essais. Réessaie dans quelques minutes.',
  user_already_exists: 'Un compte existe déjà avec cet email : connecte-toi.',
}

type AuthFailure = { message: string; code?: string | undefined }

export const isEmailNotConfirmed = (error: AuthFailure | null) => error?.code === 'email_not_confirmed'

/** Lève l'erreur en français si la requête Auth a échoué */
export function checkAuth(error: AuthFailure | null) {
  if (error) throw new Error(MESSAGES[error.code ?? ''] ?? error.message)
}
