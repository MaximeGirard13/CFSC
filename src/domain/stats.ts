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
