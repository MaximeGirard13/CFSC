import { TZDate } from '@date-fns/tz'
import type { MatchRow } from '@/types/database.types'

/** Date civile au format YYYY-MM-DD */
export type DayKey = string

const DAY = 86_400_000
const pad = (n: number) => String(n).padStart(2, '0')
const toUtc = (day: DayKey) => new Date(`${day}T00:00:00Z`)

export const addDays = (day: DayKey, n: number): DayKey =>
  new Date(toUtc(day).getTime() + n * DAY).toISOString().slice(0, 10)

/** 1 = lundi … 7 = dimanche */
export const isoWeekday = (day: DayKey) => toUtc(day).getUTCDay() || 7

/** La clé d'une semaine est son mercredi */
export const weekKeyOf = (day: DayKey): DayKey => addDays(day, 3 - isoWeekday(day))

export const addWeeks = (weekKey: DayKey, n: number) => addDays(weekKey, n * 7)

export const weekBounds = (weekKey: DayKey) => ({
  monday: addDays(weekKey, -2),
  sunday: addDays(weekKey, 4),
})

export function localParts(instant: string | number | Date, timezone: string) {
  const d = new TZDate(new Date(instant).getTime(), timezone)
  return {
    day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  }
}

export function toInstant(day: DayKey, time: string, timezone: string): string {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number)
  const [h = 0, min = 0] = time.split(':').map(Number)
  return new Date(new TZDate(y, m - 1, d, h, min, timezone).getTime()).toISOString()
}

type Timed = Pick<MatchRow, 'scheduled_at' | 'duration_min'>
export const kickoffTime = (match: Timed) => new Date(match.scheduled_at).getTime()
export const endTime = (match: Timed) => kickoffTime(match) + match.duration_min * 60_000

/** Après le coup d'envoi : date, dispos, sélection et compos sont verrouillées */
export const isLocked = (match: Timed, now: Date) => now.getTime() >= kickoffTime(match)
export const isPlayed = (match: Timed, now: Date) => now.getTime() >= endTime(match)

export type MatchPhase = 'upcoming' | 'live' | 'finished'
export const matchPhase = (match: Timed, now: Date): MatchPhase =>
  isPlayed(match, now) ? 'finished' : isLocked(match, now) ? 'live' : 'upcoming'

export function nextMatch<M extends Timed & { cancelled_at: string | null }>(matches: M[], now: Date) {
  return [...matches]
    .filter((m) => !m.cancelled_at && !isPlayed(m, now))
    .sort((a, b) => kickoffTime(a) - kickoffTime(b))[0]
}

/** Semaine affichée par défaut quand aucun match n'est encore créé */
export function upcomingWeekKey(now: Date, timezone: string, matchWeekday: number): DayKey {
  const today = localParts(now, timezone).day
  const key = weekKeyOf(today)
  return today > addDays(key, matchWeekday - 3) ? addWeeks(key, 1) : key
}

const format = (instant: string, timezone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, ...options }).format(new Date(instant))

export const formatLongDate = (instant: string, timezone: string) =>
  format(instant, timezone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** Jour de la semaine, jour et mois, sans l'année (« mercredi 9 décembre ») */
export const formatDayMonth = (instant: string, timezone: string) =>
  format(instant, timezone, { weekday: 'long', day: 'numeric', month: 'long' })

export const formatShortDate = (instant: string, timezone: string) =>
  format(instant, timezone, { weekday: 'short', day: 'numeric', month: 'short' })

/** Date courte, avec l'année seulement si ce n'est pas celle de `now` (« mer. 9 déc. », « mer. 9 déc. 2026 ») */
export const formatShortDateWithYear = (instant: string, timezone: string, now: Date) => {
  const year = (d: Date) => format(d.toISOString(), timezone, { year: 'numeric' })
  return year(new Date(instant)) === year(now)
    ? formatShortDate(instant, timezone)
    : format(instant, timezone, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export const formatTime = (instant: string, timezone: string) =>
  format(instant, timezone, { hour: '2-digit', minute: '2-digit' })

export const formatDay = (day: DayKey) =>
  format(`${day}T12:00:00Z`, 'UTC', { day: 'numeric', month: 'long' })

/** Plage d'une semaine, du lundi au dimanche : « 14 au 20 déc. 2026 », « 28 déc. 2026 au 3 janv. 2027 » */
export function formatWeekRange(monday: DayKey, sunday: DayKey): string {
  const [y1, m1] = monday.split('-')
  const [y2, m2] = sunday.split('-')
  const day = (d: DayKey) => Number(d.split('-')[2])
  const monthYear = (d: DayKey) => format(`${d}T12:00:00Z`, 'UTC', { month: 'short', year: 'numeric' })
  if (y1 !== y2) return `${day(monday)} ${monthYear(monday)} au ${day(sunday)} ${monthYear(sunday)}`
  if (m1 !== m2) {
    return `${day(monday)} ${format(`${monday}T12:00:00Z`, 'UTC', { month: 'short' })} au ${day(sunday)} ${monthYear(sunday)}`
  }
  return `${day(monday)} au ${day(sunday)} ${monthYear(sunday)}`
}

/** Fin du vote pour l'homme du match : minuit le soir du match, heure du groupe */
export const mvpVoteDeadline = (scheduledAt: string, timezone: string) =>
  new Date(toInstant(addDays(localParts(scheduledAt, timezone).day, 1), '00:00', timezone))
