// Contact de l'éditeur de l'application (mentions légales, exercice des droits RGPD)

export const CONTACT_SUBJECT = 'Classico Social Club : contact'
export const GDPR_SUBJECT = 'Classico Social Club : mes données personnelles'

/** Même règle que la contrainte SQL de app_settings.editor_contact_email (054) */
export function isContactEmail(value: string) {
  return value.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}

/** Lien mailto avec objet prérempli */
export function contactMailto(email: string, subject = CONTACT_SUBJECT) {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`
}

/**
 * Qui peut modifier l'adresse de contact (migrations 053 et 054) : l'éditeur seul, c'est-à-dire
 * l'administrateur principal non supprimable. L'adresse est unique pour toute l'appli : la changer
 * la change pour tous les groupes. Les autres administrateurs la voient sans la changer.
 */
export function canEditEditorContact(me: { is_admin?: boolean; is_protected_default?: boolean }): boolean {
  return Boolean(me.is_admin && me.is_protected_default)
}
