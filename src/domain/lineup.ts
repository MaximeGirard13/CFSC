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
