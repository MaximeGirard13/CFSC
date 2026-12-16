const KEY = 'fdm.invite'

/** Prévient l'appli déjà ouverte qu'un lien d'invitation vient d'être suivi */
export const INVITE_EVENT = 'fdm:invite'

export const saveInviteCode = (code: string) => {
  localStorage.setItem(KEY, code)
  window.dispatchEvent(new Event(INVITE_EVENT))
}
export const readInviteCode = () => localStorage.getItem(KEY)
export const clearInviteCode = () => localStorage.removeItem(KEY)

export const inviteLink = (code: string) => `${window.location.origin}/join/${code}`

/**
 * Accepte le code seul ou le lien d'invitation complet collé tel quel
 * (https://…/join/<code>, avec ou sans « / », « ? » ou « # » à la fin).
 */
export const parseInviteCode = (input: string) => {
  const value = input.trim()
  const match = /\/join\/([^/?#\s]+)/i.exec(value)
  return (match?.[1] ? decodeURIComponent(match[1]) : value).trim()
}
