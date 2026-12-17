import { describe, expect, it } from 'vitest'
import { match, player, TZ } from '@/test/mockApp'
import type { AvailabilityStatus, HistoryRow } from '@/types/database.types'
import { arbitrage, participationTable, type AbsenceReason, type ParticipationInput } from './participation'
import { guestKey, type Draft } from './selection'

const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l']
const players = ids.map((id) => player(id))
const name = (p: { first_name: string }) => p.first_name

const m1 = match({ id: 'm1', scheduled_at: '2026-12-02T18:30:00Z' })
const m2 = match({ id: 'm2', scheduled_at: '2026-12-09T18:30:00Z' })
const cancelled = match({ id: 'mx', scheduled_at: '2026-12-09T18:30:00Z', cancelled_at: '2026-12-08T10:00:00Z' })
const next = match({ id: 'm3', scheduled_at: '2026-12-16T18:30:00Z' })

const hist = (matchId: string, keys: string[]): HistoryRow => ({
  id: `h-${matchId}`, group_id: 'g1', match_id: matchId, week_key: '', played_at: '', title: '',
  turquoise: keys.slice(0, 5).map((key) => ({ key, name: key })),
  noire: keys.slice(5).map((key) => ({ key, name: key })),
  score_turquoise: null, score_noire: null, author_player_id: null, author_name: '', voters: [],
  archived_by: null, archived_at: '',
})
const statuses = (entries: Record<string, AvailabilityStatus>) => new Map(Object.entries(entries))

function input(overrides: Partial<ParticipationInput> = {}): ParticipationInput {
  return {
    players,
    matches: [m1, m2, cancelled, next],
    // m1 : a→j ont joué ; m2 : seulement Les 10 publiés (pas encore archivé)
    history: [hist('m1', ids.slice(0, 10))],
    selections: new Map<string, Draft>([
      ['m2', { starters: ['c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'], substitutes: ['a'] }],
    ]),
    availabilities: new Map([
      ['m1', statuses({ k: 'available', l: 'unavailable' })],
      ['m2', statuses({ b: 'available' })],
      ['m3', statuses(Object.fromEntries(ids.map((id) => [id, 'available' as const])))],
    ]),
    absences: new Map<string, Map<string, AbsenceReason>>(),
    timezone: TZ,
    now: new Date('2026-12-14T10:00:00Z'),
    ...overrides,
  }
}

describe('participationTable', () => {
  it('montre le prochain match puis les matchs joués, sans les annulés', () => {
    const { columns } = participationTable(input())
    expect(columns.map((c) => [c.match.id, c.upcoming])).toEqual([['m3', true], ['m2', false], ['m1', false]])
  })

  it('distingue joué, dispo non retenu, indisponible, sans réponse', () => {
    const { rows } = participationTable(input())
    const row = (id: string) => rows.find((r) => r.player.id === id)!
    expect(row('k').cells.get('m1')).toBe('benched')
    expect(row('l').cells.get('m1')).toBe('unavailable')
    expect(row('b').cells.get('m2')).toBe('benched')
    expect(row('a').cells.get('m2')).toBe('benched') // remplaçant qui n'a pas joué
    expect(row('k').cells.get('m2')).toBe('played') // Les 10 publiés, pas encore archivé
    expect(row('a').totals).toMatchObject({ played: 1, benched: 1, rate: 0.5 })
    expect(row('l').totals).toMatchObject({ played: 1, unavailable: 1, rate: 1 })
  })

  it('l\'historique prime sur Les 10 publiés', () => {
    const selections = new Map([['m1', { starters: ['k'], substitutes: [] } as Draft]])
    const { rows } = participationTable(input({ selections }))
    expect(rows.find((r) => r.player.id === 'k')!.cells.get('m1')).toBe('benched')
  })

  it('blessure et absence : relevé au coup d\'envoi, sinon période en cours', () => {
    const absences = new Map([['m1', new Map<string, AbsenceReason>([['l', 'injured']])]])
    const withPeriod = players.map((p) => p.id === 'k'
      ? { ...p, is_long_absent: true, long_absent_since: '2026-12-01', long_absent_until: '2026-12-05' }
      : p)
    const { rows } = participationTable(input({ absences, players: withPeriod }))
    const row = (id: string) => rows.find((r) => r.player.id === id)!
    expect(row('l').cells.get('m1')).toBe('injured')
    expect(row('k').cells.get('m1')).toBe('long_absent')
    expect(row('k').cells.get('m2')).toBe('played')
    expect(row('k').totals.absent).toBe(1)
  })

  it('limite aux N derniers matchs joués', () => {
    const { columns } = participationTable(input({ limit: 1 }))
    expect(columns.map((c) => c.match.id)).toEqual(['m3', 'm2'])
  })
})

describe('arbitrage', () => {
  it('classe les dispos du moins joué au plus joué et marque la limite', () => {
    const selections = new Map(input().selections)
    selections.set('m3', { starters: ids.slice(0, 10), substitutes: [] })
    const table = participationTable(input({ selections }))
    const result = arbitrage(table.rows, table.columns[0], name)!
    expect(result.extra).toBe(2)
    // a et b : 1 joué et 1 fois non retenu ; k : 1 joué, 1 non retenu
    const order = result.entries.map((e) => e.row.player.id)
    expect(order.slice(0, 3)).toEqual(['a', 'b', 'k'])
    const l = result.entries.find((e) => e.row.player.id === 'l')!
    expect(l.inside).toBe(true)
    const outside = result.entries.filter((e) => !e.inside)
    expect(outside).toHaveLength(2)
    expect(outside.every((e) => e.selected)).toBe(true) // dans Les 10 mais moins prioritaires
    expect(result.published).toBe(true)
  })

  it('les invités titulaires prennent des places', () => {
    const selections = new Map(input().selections)
    selections.set('m3', { starters: [guestKey('Paul'), guestKey('Léo')], substitutes: [] })
    const table = participationTable(input({ selections }))
    const result = arbitrage(table.rows, table.columns[0], name)!
    expect(result.places).toBe(8)
    expect(result.extra).toBe(4)
  })

  it('pas d\'arbitrage sans prochain match', () => {
    const table = participationTable(input({ matches: [m1] }))
    expect(arbitrage(table.rows, table.columns[0], name)).toBeNull()
  })
})
