/** Titre « Président <abréviation du club> » (migration 041). Sans abréviation réglée : « Président ». */
export function presidentTitle(group: { short_name?: string | null }): string {
  const abbr = group.short_name?.trim()
  return abbr ? `Président ${abbr}` : 'Président'
}

/** Le président actuel du groupe, s'il y en a un (un seul possible, garanti par la base) */
export function findPresident<T extends { is_president?: boolean }>(players: readonly T[]): T | undefined {
  return players.find((p) => p.is_president)
}

/**
 * Qui peut attribuer, transmettre ou retirer le titre (migration 048) : le président en place
 * et l'administrateur principal (non supprimable). Les autres administrateurs, non.
 */
export function canManagePresident(me: { is_admin?: boolean; is_protected_default?: boolean; is_president?: boolean }): boolean {
  return Boolean(me.is_president || (me.is_admin && me.is_protected_default))
}
