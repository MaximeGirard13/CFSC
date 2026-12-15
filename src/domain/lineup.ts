// Composition 5v5
import type { PlayerPosition } from '@/types/database.types'
import type { SlotKey } from './selection'

export const TEAM_SIZE = 5
/** Propositions de compo par match pour un membre non admin (même règle côté serveur, migration 023) */
export const MAX_COMPOSITIONS_PER_MEMBER = 3
export type Teams = { turquoise: SlotKey[]; noire: SlotKey[] }

/** Point de départ : alternance après tri par poste, pour séparer notamment les gardiens */
export function initialTeams(
  keys: SlotKey[],
  positionOf: (key: SlotKey) => PlayerPosition = () => 'Polyvalent',
): Teams {
  const order: PlayerPosition[] = ['Gardien', 'Défenseur', 'Milieu', 'Attaquant', 'Polyvalent']
  const sorted = [...keys].sort((a, b) => order.indexOf(positionOf(a)) - order.indexOf(positionOf(b)))
  const teams: Teams = { turquoise: [], noire: [] }
  sorted.forEach((key, i) => (i % 2 === 0 ? teams.turquoise : teams.noire).push(key))
  return teams
}

/** Échange deux joueurs, qu'ils soient dans la même équipe ou non */
export function swap(teams: Teams, a: SlotKey, b: SlotKey): Teams {
  const exchange = (key: SlotKey) => (key === a ? b : key === b ? a : key)
  return { turquoise: teams.turquoise.map(exchange), noire: teams.noire.map(exchange) }
}

export const invertColors = (teams: Teams): Teams => ({
  turquoise: teams.noire,
  noire: teams.turquoise,
})

const sameMembers = (a: SlotKey[], b: SlotKey[]) =>
  a.length === b.length && new Set([...a, ...b]).size === a.length

export function isValidLineup(teams: Teams, selected: SlotKey[]) {
  const all = [...teams.turquoise, ...teams.noire]
  return (
    teams.turquoise.length === TEAM_SIZE &&
    teams.noire.length === TEAM_SIZE &&
    new Set(all).size === all.length &&
    sameMembers(all, selected)
  )
}

/** Vrai si les 10 ont changé depuis la création de la compo */
export const playersChanged = (teams: Teams, selected: SlotKey[]) =>
  !sameMembers([...teams.turquoise, ...teams.noire], selected)

/** Compo déjà jouée (archivée dans l'Historique) avec exactement les mêmes 10 */
export type PastLineup = {
  historyId: string
  playedAt: string
  teams: Teams
  score: { turquoise: number | null; noire: number | null }
}

type ArchivedLineup = {
  id: string; match_id: string; played_at: string
  turquoise: { key: string }[]; noire: { key: string }[]
  score_turquoise: number | null; score_noire: number | null
}

/** Répartition indépendante de l'ordre des joueurs et de la couleur des maillots */
export const teamsSignature = (teams: Teams) =>
  [teams.turquoise, teams.noire].map((team) => [...team].sort().join(',')).sort().join('|')

/**
 * Compos archivées jouées avec les mêmes 10 (ordre et remplaçants ignorés), la plus récente d'abord.
 * Une même répartition jouée plusieurs fois (maillots inversés ou non) n'apparaît qu'une fois
 * (la dernière), et pas du tout si elle est déjà proposée pour ce match.
 */
export function pastLineupsFor(
  history: ArchivedLineup[], starters: SlotKey[], proposed: Teams[], currentMatchId: string,
): PastLineup[] {
  if (starters.length !== 2 * TEAM_SIZE) return []
  const seen = new Set(proposed.map(teamsSignature))
  return [...history]
    .sort((a, b) => b.played_at.localeCompare(a.played_at))
    .flatMap((h) => {
      const teams = { turquoise: h.turquoise.map((p) => p.key), noire: h.noire.map((p) => p.key) }
      const signature = teamsSignature(teams)
      if (h.match_id === currentMatchId || seen.has(signature) || !isValidLineup(teams, starters)) return []
      seen.add(signature)
      return [{
        historyId: h.id, playedAt: h.played_at, teams,
        score: { turquoise: h.score_turquoise, noire: h.score_noire },
      }]
    })
}

/** Même répartition avec les mêmes maillots (ordre des joueurs ignoré) : c'est la même compo */
export const sameLineup = (a: Teams, b: Teams) => {
  const key = (team: SlotKey[]) => [...team].sort().join(',')
  return key(a.turquoise) === key(b.turquoise) && key(a.noire) === key(b.noire)
}
