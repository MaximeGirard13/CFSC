import type { HistoryRow } from '@/types/database.types'

export type PlayerStats = { played: number; wins: number }

export function playerStats(history: HistoryRow[]) {
  const stats = new Map<string, PlayerStats>()
  for (const match of history) {
    const { score_turquoise: t, score_noire: n } = match
    const sides = [
      { team: match.turquoise, won: t !== null && n !== null && t > n },
      { team: match.noire, won: t !== null && n !== null && n > t },
    ]
    for (const { team, won } of sides) {
      for (const { key } of team) {
        const current = stats.get(key) ?? { played: 0, wins: 0 }
        stats.set(key, { played: current.played + 1, wins: current.wins + (won ? 1 : 0) })
      }
    }
  }
  return stats
}

/** Joueur(s) ayant reçu le plus de voix */
export function mvpWinners(votes: { voted_player_id: string }[]) {
  const tally = new Map<string, number>()
  for (const v of votes) tally.set(v.voted_player_id, (tally.get(v.voted_player_id) ?? 0) + 1)
  const best = Math.max(0, ...tally.values())
  return { ids: [...tally].filter(([, n]) => n === best).map(([id]) => id), votes: best }
}

export type Side = 'turquoise' | 'noire'
export type MatchOutcome = Side | 'nul' | null

/** Maillot vainqueur d'un match archivé ; null tant que le score n'est pas saisi */
export function matchOutcome(match: Pick<HistoryRow, 'score_turquoise' | 'score_noire'>): MatchOutcome {
  const { score_turquoise: t, score_noire: n } = match
  if (t === null || n === null) return null
  return t > n ? 'turquoise' : n > t ? 'noire' : 'nul'
}

export type JerseyRecord = { played: number; wins: number; draws: number; losses: number }
const emptyRecord = (): JerseyRecord => ({ played: 0, wins: 0, draws: 0, losses: 0 })

/**
 * Bilan par maillot : victoires de chaque couleur sur tous les matchs joués,
 * et, si un joueur est donné, ses matchs sous chaque maillot.
 */
export function jerseyRecords(history: HistoryRow[], playerKey?: string) {
  const teams = { turquoise: emptyRecord(), noire: emptyRecord() }
  const player = { turquoise: emptyRecord(), noire: emptyRecord() }
  for (const match of history) {
    const outcome = matchOutcome(match)
    for (const side of ['turquoise', 'noire'] as const) {
      const wore = playerKey !== undefined && match[side].some((p) => p.key === playerKey)
      for (const record of wore ? [teams[side], player[side]] : [teams[side]]) {
        record.played += 1
        if (outcome === side) record.wins += 1
        else if (outcome === 'nul') record.draws += 1
        else if (outcome) record.losses += 1
      }
    }
  }
  return { teams, player }
}
