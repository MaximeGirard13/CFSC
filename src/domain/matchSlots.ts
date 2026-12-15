import type { GroupRow, MatchRow, MatchSlot } from '@/types/database.types'
import { addDays, toInstant, weekBounds } from './weeks'

export const MAX_MATCHES_PER_WEEK = 3

type SlotGroup = Pick<GroupRow, 'match_weekday' | 'default_kickoff' | 'match_duration_min' | 'extra_matches'
  | 'open_days_before' | 'default_open_time' | 'mvp_vote_enabled'>

/**
 * Valeurs par défaut des 3 matchs possibles de la semaine. Match 1 = réglages habituels du groupe ;
 * matchs 2 et 3 = groups.extra_matches, sinon le lendemain (puis le surlendemain) à la même heure.
 */
export function matchSlots(group: SlotGroup): MatchSlot[] {
  const first: MatchSlot = {
    weekday: group.match_weekday, kickoff: group.default_kickoff.slice(0, 5), duration_min: group.match_duration_min,
    open_days_before: group.open_days_before, open_time: group.default_open_time.slice(0, 5),
    mvp_vote: group.mvp_vote_enabled,
  }
  const extra = group.extra_matches ?? []
  return [first, ...[1, 2].map((i) => {
    const saved = extra[i - 1]
    // Ouverture absente (réglages enregistrés avant la migration 039) : celle du match 1
    return saved
      ? {
          ...first, ...saved, kickoff: saved.kickoff.slice(0, 5),
          open_time: (saved.open_time ?? first.open_time).slice(0, 5),
        }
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
): { scheduled_at: string; duration_min: number; slot: number } {
  const { monday, sunday } = weekBounds(weekKey)
  const taken = new Set(weekMatches.map((m) => new Date(m.scheduled_at).getTime()))
  const free = (at: string) => new Date(at) > now && !taken.has(new Date(at).getTime())
  const slots = matchSlots(group).slice(0, Math.min(group.max_matches_per_week, MAX_MATCHES_PER_WEEK))
  for (const [i, slot] of slots.entries()) {
    const at = toInstant(addDays(monday, slot.weekday - 1), slot.kickoff, timezone)
    if (free(at)) return { scheduled_at: at, duration_min: slot.duration_min, slot: i + 1 }
  }
  const [first] = slots as [MatchSlot]
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, (first.weekday - 1 + i) % 7))
  const at = days.map((day) => toInstant(day, first.kickoff, timezone)).find(free)
    ?? toInstant(sunday, first.kickoff, timezone)
  return { scheduled_at: at, duration_min: first.duration_min, slot: Math.min(weekMatches.length + 1, MAX_MATCHES_PER_WEEK) }
}

/** Règle d'ouverture automatique d'un match, selon son rang (match 1 si inconnu ou non réglé) */
export function slotRule(group: Pick<GroupRow, 'open_days_before' | 'default_open_time' | 'extra_matches'>, slot = 1) {
  const saved = slot > 1 ? group.extra_matches?.[slot - 2] : undefined
  return {
    daysBefore: saved?.open_days_before ?? group.open_days_before,
    time: (saved?.open_time ?? group.default_open_time).slice(0, 5),
  }
}

/** Vote « Homme du match » activé pour ce match : son choix, sinon la valeur par défaut de son rang */
export function mvpEnabled(
  group: Pick<GroupRow, 'mvp_vote_enabled' | 'extra_matches'>,
  match?: Pick<MatchRow, 'slot' | 'mvp_vote'> | null,
): boolean {
  if (typeof match?.mvp_vote === 'boolean') return match.mvp_vote
  const slot = match?.slot ?? 1
  const saved = slot > 1 ? group.extra_matches?.[slot - 2]?.mvp_vote : undefined
  return saved ?? group.mvp_vote_enabled
}

/**
 * Matchs affichés dans une semaine. Un match 2 ou 3 annulé disparaît (il ne se rétablit pas).
 * Un match 1 annulé n'est montré que si la semaine n'a plus de match 1 actif, et un seul : le premier créé.
 * (Les anciens essais d'avant les rangs sont tous des « match 1 » : leurs annulés restent ainsi cachés.)
 */
export function shownInWeek<M extends Pick<MatchRow, 'cancelled_at' | 'slot' | 'created_at'>>(week: M[]): M[] {
  const first = (m: M) => (m.slot ?? 1) === 1
  if (week.some((m) => first(m) && !m.cancelled_at)) return week.filter((m) => !m.cancelled_at)
  const [cancelled] = week.filter((m) => first(m) && m.cancelled_at)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
  return week.filter((m) => !m.cancelled_at || m === cancelled)
}
