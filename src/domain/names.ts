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

/** Minuscules sans accents, pour comparer « Éloïse » et « eloise » */
export function foldText(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('fr').trim()
}

/** Vrai si chaque mot recherché se retrouve dans le prénom, le nom ou le surnom */
export function matchesSearch(
  p: { first_name: string; last_name?: string | null; nickname?: string | null },
  query: string,
) {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const haystack = foldText([p.first_name, p.last_name, p.nickname].filter(Boolean).join(' '))
  return words.every((w) => haystack.includes(w))
}

/** Ordre alphabétique sur le nom affiché (surnom sinon prénom), sans tenir compte des accents ni de la casse */
export function compareByName(
  a: { first_name: string; nickname?: string | null },
  b: { first_name: string; nickname?: string | null },
) {
  const name = (p: { first_name: string; nickname?: string | null }) => p.nickname || p.first_name
  return name(a).localeCompare(name(b), 'fr', { sensitivity: 'base', numeric: true })
    || a.first_name.localeCompare(b.first_name, 'fr', { sensitivity: 'base' })
}
