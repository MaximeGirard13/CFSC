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
