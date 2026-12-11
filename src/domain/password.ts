// Règles de mot de passe inspirées de la recommandation CNIL (délibération 2022-100) :
// 12 caractères minimum mêlant majuscules, minuscules, chiffres et caractères spéciaux.
// Ces règles s'appliquent à la création ou au changement d'un mot de passe, jamais à la connexion.

export const PASSWORD_MIN_LENGTH = 12

export type PasswordRule = { id: string; label: string; ok: boolean }

export function passwordRules(password: string): PasswordRule[] {
  return [
    { id: 'length', label: `${PASSWORD_MIN_LENGTH} caractères minimum`, ok: password.length >= PASSWORD_MIN_LENGTH },
    { id: 'lower', label: 'Une minuscule', ok: /\p{Ll}/u.test(password) },
    { id: 'upper', label: 'Une majuscule', ok: /\p{Lu}/u.test(password) },
    { id: 'digit', label: 'Un chiffre', ok: /\d/.test(password) },
    { id: 'special', label: 'Un caractère spécial (! ? , . - _ @ #…)', ok: /[^\p{L}\d]/u.test(password) },
  ]
}

export const isStrongPassword = (password: string) => passwordRules(password).every((rule) => rule.ok)
