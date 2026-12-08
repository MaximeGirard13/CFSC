/** Découpe une liste collée (lignes, virgules, points-virgules) et écarte les doublons */
export function parseNames(text: string, current: string[]) {
  const known = new Set(current.map((n) => n.toLocaleLowerCase('fr')))
  const seen = new Set<string>()
  const fresh: string[] = []
  const existing: string[] = []
  for (const raw of text.split(/[\n,;]+/)) {
    // Retire puces et numéros de liste ; ignore les numéros de téléphone seuls
    const name = raw.replace(/^[\s\-•*~]*(\d+[.)]\s*)?[~\s]*/, '').trim().slice(0, 60)
    const key = name.toLocaleLowerCase('fr')
    if (!name || /^\+?[\d\s().-]+$/.test(name) || seen.has(key)) continue
    seen.add(key)
    ;(known.has(key) ? existing : fresh).push(name)
  }
  return { fresh, existing }
}
