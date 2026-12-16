export const DELETE_CONFIRMATION = 'SUPPRIMER'

/** Le titre de président est obligatoire (migration 049) : on le transmet avant de partir */
export const PRESIDENT_MUST_TRANSFER =
  'Le titre de président est obligatoire : transmets-le d’abord à un autre membre (Mon compte › onglet Profil).'

type Member = { id: string; is_admin: boolean; is_protected_default: boolean; is_president?: boolean }

/** Motif empêchant l'effacement d'un compte, ou null s'il est autorisé */
export function deletionBlocker(target: Member, members: Member[]): string | null {
  if (target.is_protected_default) return "L'administrateur principal ne peut pas être supprimé."
  if (target.is_president) return PRESIDENT_MUST_TRANSFER
  if (target.is_admin && !members.some((m) => m.is_admin && m.id !== target.id)) {
    return 'Impossible de supprimer le dernier administrateur.'
  }
  return null
}

/** Motif empêchant de quitter le groupe (mêmes règles que leave_group, migration 055), ou null */
export function leaveBlocker(me: Member, members: Member[]): string | null {
  if (me.is_protected_default) {
    return 'Tu es l’administrateur principal : tu ne peux pas quitter ce groupe. Pour t’en séparer, utilise « Supprimer le groupe » plus bas.'
  }
  if (me.is_president) return PRESIDENT_MUST_TRANSFER
  if (me.is_admin && !members.some((m) => m.is_admin && m.id !== me.id)) {
    return 'Tu es le dernier administrateur : nomme d’abord un autre administrateur (Administration › Membres).'
  }
  return null
}

export function maskEmail(email: string) {
  const [user = '', domain = ''] = email.split('@')
  return `${user.slice(0, 2)}•••@${domain}`
}
