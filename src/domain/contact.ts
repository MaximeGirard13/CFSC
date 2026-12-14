// Contact de l'éditeur de l'application (mentions légales, exercice des droits RGPD)

export const CONTACT_SUBJECT = 'Classico du Mercredi : contact'
export const GDPR_SUBJECT = 'Classico du Mercredi : mes données personnelles'

/** Même règle que la contrainte SQL de groups.contact_email */
export function isContactEmail(value: string) {
  return value.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}

/** Lien mailto avec objet prérempli */
export function contactMailto(email: string, subject = CONTACT_SUBJECT) {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`
}
