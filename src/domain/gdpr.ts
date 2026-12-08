export const DELETE_CONFIRMATION = 'SUPPRIMER'

type Member = { id: string; is_admin: boolean; is_protected_default: boolean }

/** Motif empêchant l'effacement d'un compte, ou null s'il est autorisé */
export function deletionBlocker(target: Member, members: Member[]): string | null {
  if (target.is_protected_default) return "L'administrateur principal ne peut pas être supprimé."
  if (target.is_admin && !members.some((m) => m.is_admin && m.id !== target.id)) {
    return 'Impossible de supprimer le dernier administrateur.'
  }
  return null
}

export function maskEmail(email: string) {
  const [user = '', domain = ''] = email.split('@')
  return `${user.slice(0, 2)}•••@${domain}`
}
