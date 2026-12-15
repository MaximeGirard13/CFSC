import { describe, expect, it } from 'vitest'
import { matchSlots, nextMatchSlot } from './matchSlots'

const group = { match_weekday: 3, default_kickoff: '19:30:00', match_duration_min: 60, max_matches_per_week: 3 }
const now = new Date('2026-12-14T10:00:00Z') // lundi
const tz = 'Europe/Paris'

describe('Matchs de la semaine : valeurs par défaut', () => {
  it('sans réglage, matchs 2 et 3 = lendemain et surlendemain à la même heure', () => {
    expect(matchSlots(group)).toEqual([
      { weekday: 3, kickoff: '19:30', duration_min: 60 },
      { weekday: 4, kickoff: '19:30', duration_min: 60 },
      { weekday: 5, kickoff: '19:30', duration_min: 60 },
    ])
  })

  it('le match ajouté prend les valeurs du match 2 quand le match 1 existe', () => {
    const extra_matches = [{ weekday: 5, kickoff: '20:00', duration_min: 90 }]
    const first = { scheduled_at: '2026-12-16T18:30:00+00:00' }
    expect(nextMatchSlot({ ...group, extra_matches }, '2026-12-16', [first], now, tz))
      .toEqual({ scheduled_at: '2026-12-18T19:00:00.000Z', duration_min: 90 })
  })

  it('un seul match par semaine : rien ne change (jour habituel, puis jour libre suivant)', () => {
    const one = { ...group, max_matches_per_week: 1 }
    expect(nextMatchSlot(one, '2026-12-16', [], now, tz))
      .toEqual({ scheduled_at: '2026-12-16T18:30:00.000Z', duration_min: 60 })
    expect(nextMatchSlot(one, '2026-12-16', [{ scheduled_at: '2026-12-16T18:30:00Z' }], now, tz).scheduled_at)
      .toBe('2026-12-17T18:30:00.000Z')
  })
})
