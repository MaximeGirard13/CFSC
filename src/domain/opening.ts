import { addDays, endTime, localParts, toInstant } from './weeks'
import type { MatchRow } from '@/types/database.types'

/** Règle du groupe : ouverture des dispos X jours avant le match, à telle heure (mêmes calculs que la base) */
export type OpeningRule = { daysBefore: number; time: string }

export const MAX_DAYS_BEFORE = 14

export function ruleOpening(scheduledAt: string, timezone: string, rule: OpeningRule): string {
  const day = addDays(localParts(scheduledAt, timezone).day, -rule.daysBefore)
  return toInstant(day, rule.time, timezone)
}

type Slot = Pick<MatchRow, 'id' | 'scheduled_at' | 'duration_min' | 'cancelled_at'>

/** Fin du dernier match non annulé avant celui-ci (en ms), ou null */
export function previousMatchEnd(matches: Slot[], match: Slot): number | null {
  const kickoff = new Date(match.scheduled_at).getTime()
  const ends = matches
    .filter((m) => m.id !== match.id && !m.cancelled_at && new Date(m.scheduled_at).getTime() < kickoff)
    .map(endTime)
  return ends.length ? Math.max(...ends) : null
}

/** Ouverture effective : la règle, repoussée à la fin du match précédent, jamais après le coup d'envoi */
export function effectiveOpening(matches: Slot[], match: Slot, timezone: string, rule: OpeningRule) {
  const ruled = new Date(ruleOpening(match.scheduled_at, timezone, rule)).getTime()
  const floor = previousMatchEnd(matches, match)
  const at = Math.min(Math.max(ruled, floor ?? ruled), new Date(match.scheduled_at).getTime())
  return { at, ruled, floor, tooEarly: floor !== null && ruled < floor }
}
