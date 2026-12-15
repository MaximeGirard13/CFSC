import type { GroupRow, MatchRow, MatchSlot } from '@/types/database.types'
import { addDays, toInstant, weekBounds } from './weeks'

export const MAX_MATCHES_PER_WEEK = 3

type SlotGroup = Pick<GroupRow, 'match_weekday' | 'default_kickoff' | 'match_duration_min' | 'extra_matches'>

/**
 * Valeurs par défaut des 3 matchs possibles de la semaine. Match 1 = réglages habituels du groupe ;
 * matchs 2 et 3 = groups.extra_matches, sinon le lendemain (puis le surlendemain) à la même heure.
 */
export function matchSlots(group: SlotGroup): MatchSlot[] {
  const first: MatchSlot = {
    weekday: group.match_weekday, kickoff: group.default_kickoff.slice(0, 5), duration_min: group.match_duration_min,
  }
  const extra = group.extra_matches ?? []
  return [first, ...[1, 2].map((i) => {
    const saved = extra[i - 1]
    return saved
      ? { ...saved, kickoff: saved.kickoff.slice(0, 5) }
      : { ...first, weekday: ((first.weekday - 1 + i) % 7) + 1 }
  })]
}

/**
 * Date du prochain match à ajouter : le premier match par défaut (1, 2 puis 3, dans la limite du maximum)
 * encore à venir et pas déjà pris. Sinon, le premier jour libre à partir du jour habituel.
 */
export function nextMatchSlot(
  group: SlotGroup & Pick<GroupRow, 'max_matches_per_week'>,
  weekKey: string, weekMatches: Pick<MatchRow, 'scheduled_at'>[], now: Date, timezone: string,
): { scheduled_at: string; duration_min: number } {
  const { monday, sunday } = weekBounds(weekKey)
  const taken = new Set(weekMatches.map((m) => new Date(m.scheduled_at).getTime()))
  const free = (at: string) => new Date(at) > now && !taken.has(new Date(at).getTime())
  const slots = matchSlots(group).slice(0, Math.min(group.max_matches_per_week, MAX_MATCHES_PER_WEEK))
  for (const slot of slots) {
    const at = toInstant(addDays(monday, slot.weekday - 1), slot.kickoff, timezone)
    if (free(at)) return { scheduled_at: at, duration_min: slot.duration_min }
  }
  const [first] = slots as [MatchSlot]
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, (first.weekday - 1 + i) % 7))
  const at = days.map((day) => toInstant(day, first.kickoff, timezone)).find(free)
    ?? toInstant(sunday, first.kickoff, timezone)
  return { scheduled_at: at, duration_min: first.duration_min }
}
