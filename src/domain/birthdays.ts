import type { DayKey } from './weeks'

const DAY = 86_400_000
const parts = (day: DayKey) => day.split('-').map(Number) as [number, number, number]

export function ageOn(birthDate: DayKey, today: DayKey) {
  const [by, bm, bd] = parts(birthDate)
  const [y, m, d] = parts(today)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}

/** Prochaine date anniversaire (le 29 février tombe le 1er mars les années non bissextiles) */
export function nextBirthday(birthDate: DayKey, today: DayKey) {
  const [birthYear, month, day] = parts(birthDate)
  const [year] = parts(today)
  const todayTime = Date.UTC(...utc(today))
  let target = Date.UTC(year, month - 1, day)
  if (target < todayTime) target = Date.UTC(year + 1, month - 1, day)
  return {
    date: new Date(target).toISOString().slice(0, 10),
    daysUntil: Math.round((target - todayTime) / DAY),
    age: new Date(target).getUTCFullYear() - birthYear,
  }
}

function utc(day: DayKey): [number, number, number] {
  const [y, m, d] = parts(day)
  return [y, m - 1, d]
}

export function upcomingBirthdays<P extends { birth_date: string | null }>(
  players: P[],
  today: DayKey,
  limit = 4,
) {
  return players
    .flatMap((player) =>
      player.birth_date ? [{ player, ...nextBirthday(player.birth_date, today) }] : [],
    )
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, limit)
}
