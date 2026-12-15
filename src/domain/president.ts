/** Titre « Président <abréviation du club> » (migration 041). Sans abréviation réglée : « Président ». */
export function presidentTitle(group: { short_name?: string | null }): string {
  const abbr = group.short_name?.trim()
  return abbr ? `Président ${abbr}` : 'Président'
}

/** Le président actuel du groupe, s'il y en a un (un seul possible, garanti par la base) */
export function findPresident<T extends { is_president?: boolean }>(players: readonly T[]): T | undefined {
  return players.find((p) => p.is_president)
}
