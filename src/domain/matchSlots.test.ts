import { describe, expect, it } from 'vitest'
import type { MatchSlot } from '@/types/database.types'
import { matchSlots, nextMatchSlot, slotRule } from './matchSlots'

const group = {
  match_weekday: 3, default_kickoff: '19:30:00', match_duration_min: 60, max_matches_per_week: 3,
  open_days_before: 2, default_open_time: '08:00:00',
}
const open = { open_days_before: 2, open_time: '08:00' }
const now = new Date('2026-12-14T10:00:00Z') // lundi
const tz = 'Europe/Paris'

describe('Matchs de la semaine : valeurs par défaut', () => {
  it('sans réglage, matchs 2 et 3 = lendemain et surlendemain à la même heure', () => {
    expect(matchSlots(group)).toEqual([
      { weekday: 3, kickoff: '19:30', duration_min: 60, ...open },
      { weekday: 4, kickoff: '19:30', duration_min: 60, ...open },
      { weekday: 5, kickoff: '19:30', duration_min: 60, ...open },
    ])
  })

  it('le match ajouté prend les valeurs du match 2 quand le match 1 existe', () => {
    const extra_matches = [{ weekday: 5, kickoff: '20:00', duration_min: 90, open_days_before: 1, open_time: '12:00' }]
    const first = { scheduled_at: '2026-12-16T18:30:00+00:00' }
    expect(nextMatchSlot({ ...group, extra_matches }, '2026-12-16', [first], now, tz))
      .toEqual({ scheduled_at: '2026-12-18T19:00:00.000Z', duration_min: 90, slot: 2 })
  })

  it('un seul match par semaine : rien ne change (jour habituel, puis jour libre suivant)', () => {
    const one = { ...group, max_matches_per_week: 1 }
    expect(nextMatchSlot(one, '2026-12-16', [], now, tz))
      .toEqual({ scheduled_at: '2026-12-16T18:30:00.000Z', duration_min: 60, slot: 1 })
    expect(nextMatchSlot(one, '2026-12-16', [{ scheduled_at: '2026-12-16T18:30:00Z' }], now, tz).scheduled_at)
      .toBe('2026-12-17T18:30:00.000Z')
  })

  it('chaque match a sa propre ouverture ; réglages anciens sans ouverture = celle du match 1', () => {
    const extra_matches = [
      { weekday: 5, kickoff: '20:00', duration_min: 90, open_days_before: 1, open_time: '12:00' },
      { weekday: 6, kickoff: '10:00', duration_min: 60 } as unknown as MatchSlot,
    ]
    expect(slotRule({ ...group, extra_matches }, 1)).toEqual({ daysBefore: 2, time: '08:00' })
    expect(slotRule({ ...group, extra_matches }, 2)).toEqual({ daysBefore: 1, time: '12:00' })
    expect(slotRule({ ...group, extra_matches }, 3)).toEqual({ daysBefore: 2, time: '08:00' })
    expect(slotRule({ ...group, extra_matches })).toEqual({ daysBefore: 2, time: '08:00' })
  })
})
