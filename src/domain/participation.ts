// Tableau des participations (Administration › Participations) : qui a joué quel match, et pourquoi
// les autres n'ont pas joué. Sert à l'arbitrage quand plus de 10 joueurs sont disponibles.
import type { AvailabilityStatus, DirectoryRow, HistoryRow, MatchRow } from '@/types/database.types'
import { absenceOn } from './availability'
import { isGuest, type Draft } from './selection'
import { isLocked, localParts, nextMatch } from './weeks'

/**
 * - played : a joué (équipes de l'historique, sinon titulaires publiés)
 * - starter / substitute : match à venir, dans Les 10 publiés ou remplaçant
 * - benched : disponible mais pas retenu (le cas qui compte pour l'arbitrage)
 * - unavailable : indisponible ce jour-là ; none : n'a pas répondu
 * - injured / long_absent : blessé ou absent longue durée au coup d'envoi
 */
export type Cell =
  | 'played' | 'starter' | 'substitute' | 'benched'
  | 'unavailable' | 'injured' | 'long_absent' | 'none'

export type AbsenceReason = 'injured' | 'long_absent'

export type ParticipationColumn = {
  match: Pick<MatchRow, 'id' | 'scheduled_at' | 'duration_min' | 'cancelled_at'>
  /** Match pas encore commencé (le prochain) : ne compte pas dans les totaux */
  upcoming: boolean
  /** Places libres pour des joueurs du groupe (10 moins les invités titulaires) */
  places: number
}

export type PlayerTotals = {
  played: number
  /** Disponible (ou remplaçant) sans jouer */
  benched: number
  unavailable: number
  absent: number
  none: number
  /** Joués / matchs où il était disponible (null si jamais disponible) */
  rate: number | null
}

export type ParticipationRow = {
  player: DirectoryRow
  cells: Map<string, Cell>
  totals: PlayerTotals
}

export type ParticipationInput = {
  players: DirectoryRow[]
  matches: MatchRow[]
  history: HistoryRow[]
  /** Titulaires et remplaçants publiés, par match */
  selections: Map<string, Draft>
  /** Dispos saisies : match → joueur → statut */
  availabilities: Map<string, Map<string, AvailabilityStatus>>
  /** Absences relevées au coup d'envoi (migration 067) : match → joueur → raison */
  absences: Map<string, Map<string, AbsenceReason>>
  timezone: string
  now: Date
  /** Nombre de matchs joués pris en compte (les plus récents), tous si absent */
  limit?: number
}

/** Matchs affichés : le prochain (s'il existe), puis les matchs joués, du plus récent au plus ancien */
export function participationColumns(input: ParticipationInput): ParticipationColumn[] {
  const { matches, history, selections, now, limit } = input
  const archived = new Set(history.map((h) => h.match_id))
  const played = matches
    .filter((m) => !m.cancelled_at && isLocked(m, now))
    // Un match passé sans équipe connue (ni historique ni Les 10 publiés) n'apprend rien
    .filter((m) => archived.has(m.id) || (selections.get(m.id)?.starters.length ?? 0) > 0)
    .sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at))
    .slice(0, limit ?? Infinity)
  const next = nextMatch(matches, now)
  const placesOf = (id: string) =>
    10 - (selections.get(id)?.starters.filter(isGuest).length ?? 0)
  return [
    ...(next ? [{ match: next, upcoming: true, places: placesOf(next.id) }] : []),
    ...played.map((match) => ({ match, upcoming: false, places: placesOf(match.id) })),
  ]
}

function cellOf(
  input: ParticipationInput, column: ParticipationColumn, player: DirectoryRow,
  teams: Map<string, Set<string>>,
): Cell {
  const id = column.match.id
  const selection = input.selections.get(id)
  if (column.upcoming) {
    if (selection?.starters.includes(player.id)) return 'starter'
    if (selection?.substitutes.includes(player.id)) return 'substitute'
  } else {
    // L'historique (équipes réellement alignées) prime sur Les 10 publiés
    const lineup = teams.get(id) ?? new Set(selection?.starters ?? [])
    if (lineup.has(player.id)) return 'played'
  }
  const day = localParts(column.match.scheduled_at, input.timezone).day
  // Relevé au coup d'envoi, sinon la période d'absence en cours (seule connue avant la 067)
  const absence = input.absences.get(id)?.get(player.id) ?? absenceOn(player, day)
  if (absence) return absence
  const status = input.availabilities.get(id)?.get(player.id)
  if (status === 'available') return 'benched'
  if (status === 'unavailable') return 'unavailable'
  // Remplaçant d'un match passé qui n'a pas joué : il était disponible
  if (!column.upcoming && selection?.substitutes.includes(player.id)) return 'benched'
  return 'none'
}

export function participationTable(input: ParticipationInput) {
  const columns = participationColumns(input)
  const teams = new Map(
    input.history.map((h) => [h.match_id, new Set([...h.turquoise, ...h.noire].map((s) => s.key))]),
  )
  const rows: ParticipationRow[] = input.players.map((player) => {
    const cells = new Map(columns.map((c) => [c.match.id, cellOf(input, c, player, teams)]))
    const totals: PlayerTotals = { played: 0, benched: 0, unavailable: 0, absent: 0, none: 0, rate: null }
    for (const column of columns) {
      if (column.upcoming) continue
      const cell = cells.get(column.match.id)!
      if (cell === 'played') totals.played++
      else if (cell === 'benched' || cell === 'substitute') totals.benched++
      else if (cell === 'unavailable') totals.unavailable++
      else if (cell === 'injured' || cell === 'long_absent') totals.absent++
      else if (cell === 'none') totals.none++
    }
    const available = totals.played + totals.benched
    totals.rate = available ? totals.played / available : null
    return { player, cells, totals }
  })
  return { columns, rows }
}

/** Le moins de matchs joués d'abord ; à égalité, celui qui a été le plus souvent laissé de côté */
export function byPriority(a: ParticipationRow, b: ParticipationRow, nameOf: (p: DirectoryRow) => string) {
  return a.totals.played - b.totals.played
    || b.totals.benched - a.totals.benched
    || nameOf(a.player).localeCompare(nameOf(b.player), 'fr')
}

const samePriority = (a: ParticipationRow, b: ParticipationRow) =>
  a.totals.played === b.totals.played && a.totals.benched === b.totals.benched

export type ArbitrageEntry = {
  row: ParticipationRow
  rank: number
  /** Dans les places disponibles selon la priorité */
  inside: boolean
  /** Dans Les 10 publiés */
  selected: boolean
  /** À égalité avec un joueur de l'autre côté de la limite : à départager */
  tie: boolean
}

/**
 * Arbitrage du prochain match : joueurs disponibles (ou déjà dans Les 10 / remplaçants), du plus
 * prioritaire (le moins joué) au moins prioritaire. Les `places` premiers jouent.
 */
export function arbitrage(
  rows: ParticipationRow[], column: ParticipationColumn | undefined, nameOf: (p: DirectoryRow) => string,
) {
  if (!column?.upcoming) return null
  const id = column.match.id
  const candidates = rows
    .filter((r) => ['starter', 'substitute', 'benched'].includes(r.cells.get(id)!))
    .sort((a, b) => byPriority(a, b, nameOf))
  const places = column.places
  const limitRow = candidates[places - 1]
  const firstOut = candidates[places]
  const entries: ArbitrageEntry[] = candidates.map((row, i) => ({
    row,
    rank: i + 1,
    inside: i < places,
    selected: row.cells.get(id) === 'starter',
    tie: Boolean(limitRow && firstOut && (samePriority(row, limitRow) && samePriority(row, firstOut))),
  }))
  const published = entries.some((e) => e.selected)
  return { match: column.match, places, entries, published, extra: Math.max(0, candidates.length - places) }
}

export const CELL_LABELS: Record<Cell, string> = {
  played: 'A joué',
  starter: 'Dans Les 10',
  substitute: 'Remplaçant',
  benched: 'Dispo, non retenu',
  unavailable: 'Indisponible',
  injured: 'Blessé',
  long_absent: 'Absent longue durée',
  none: 'Pas de réponse',
}
