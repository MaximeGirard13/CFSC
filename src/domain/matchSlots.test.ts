import { describe, expect, it } from 'vitest'
import type { MatchSlot } from '@/types/database.types'
import { matchSlots, mvpEnabled, nextMatchSlot, shownInWeek as shown, slotRule } from './matchSlots'

const group = {
  match_weekday: 3, default_kickoff: '19:30:00', match_duration_min: 60, max_matches_per_week: 3,
  open_days_before: 2, default_open_time: '08:00:00', mvp_vote_enabled: false,
}
const open = { open_days_before: 2, open_time: '08:00', mvp_vote: false }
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

  it('homme du match : choix du match, sinon défaut du rang, sinon celui du groupe', () => {
    const g = { mvp_vote_enabled: true, extra_matches: [{ ...open, weekday: 4, kickoff: '19:30', duration_min: 60, mvp_vote: false }] }
    expect(mvpEnabled(g)).toBe(true)
    expect(mvpEnabled(g, { slot: 1, mvp_vote: null })).toBe(true)
    expect(mvpEnabled(g, { slot: 2, mvp_vote: null })).toBe(false)
    expect(mvpEnabled(g, { slot: 2, mvp_vote: true })).toBe(true)
    expect(mvpEnabled(g, { slot: 3 })).toBe(true)
    expect(mvpEnabled(g, { slot: 1, mvp_vote: false })).toBe(false)
  })
})

describe('shownInWeek', () => {
  const m = (id: string, slot: number, cancelled: boolean, created = '2026-12-01') =>
    ({ id, slot, cancelled_at: cancelled ? '2026-12-15T10:00:00Z' : null, created_at: created })
  const ids = (list: { id: string }[]) => list.map((x) => x.id).join()

  it('cache les matchs 2 et 3 annulés', () => {
    expect(ids(shown([m('a', 1, false), m('b', 2, true), m('c', 3, true), m('d', 2, false)]))).toBe('a,d')
  })
  it('match 1 actif : ses doublons annulés (anciens essais) sont cachés', () => {
    expect(ids(shown([m('old', 1, true), m('a', 1, false), m('thu', 1, true), m('fri', 1, true)]))).toBe('a')
  })
  it('match 1 annulé seul : affiché, une seule fois (le premier créé)', () => {
    expect(ids(shown([m('b', 1, true, '2026-12-03'), m('a', 1, true, '2026-12-02'), m('x', 2, false)]))).toBe('a,x')
  })
})
