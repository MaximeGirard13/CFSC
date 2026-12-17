// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { writeFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Draft } from '@/domain/selection'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import type { AvailabilityStatus, HistoryRow } from '@/types/database.types'
import { Participations } from './Participations'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const names = ['Souf', 'Chris', 'Max', 'Karim', 'Yanis', 'Théo', 'Lucas', 'Hugo', 'Nico', 'Matthieu', 'Rayan', 'Julien']
const players = names.map((n) => player(n.toLowerCase(), { first_name: n }))
const keys = players.map((p) => p.id)
const past = ['2026-11-18', '2026-11-25', '2026-12-02', '2026-12-09'].map((day, i) =>
  match({ id: `p${i}`, scheduled_at: `${day}T18:30:00Z` }))
const next = match({ id: 'next', scheduled_at: '2026-12-16T18:30:00Z' })

const hist = (matchId: string, team: string[]): HistoryRow => ({
  id: `h${matchId}`, group_id: 'g1', match_id: matchId, week_key: '', played_at: '', title: '',
  turquoise: team.slice(0, 5).map((key) => ({ key, name: key })),
  noire: team.slice(5).map((key) => ({ key, name: key })),
  score_turquoise: null, score_noire: null, author_player_id: null, author_name: '', voters: [],
  archived_by: null, archived_at: '',
})
const rotate = (n: number) => [...keys.slice(n), ...keys.slice(0, n)]
const data = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))
vi.mock('@/hooks/useParticipations', () => ({ useParticipations: () => data.value }))

beforeEach(() => {
  const availabilities = new Map<string, Map<string, AvailabilityStatus>>()
  past.forEach((m, i) => availabilities.set(m.id, new Map(rotate(i * 3).map((k, j) => [k, j < 11 ? 'available' : 'unavailable']))))
  availabilities.set('next', new Map(keys.map((k) => [k, 'available'])))
  data.value = {
    loading: false,
    history: past.map((m, i) => hist(m.id, rotate(i * 3).slice(0, 10))),
    selections: new Map<string, Draft>([['next', { starters: keys.slice(0, 10), substitutes: [] }]]),
    availabilities,
    absences: new Map([['p1', new Map([['julien', 'injured']])], ['p2', new Map([['rayan', 'long_absent']])]]),
  }
  setApp({
    me: me({ is_admin: true }), roster: roster(players),
    week: { match: next, matches: [...past, next], now: new Date('2026-12-14T10:00:00Z') } as never,
  })
})
afterEach(cleanup)

describe('Participations', () => {
  it('montre le tableau et l\'arbitrage du prochain match', () => {
    const { container } = render(<Participations />)
    if (process.env.DUMP_HTML) writeFileSync(process.env.DUMP_HTML, container.innerHTML)
    expect(screen.getByText(/12 joueurs disponibles pour 10 places : 2 à laisser de côté/)).toBeTruthy()
    expect(screen.getAllByRole('img', { name: 'Blessé' })).toHaveLength(1)
    expect(screen.getAllByRole('img', { name: 'Absent longue durée' }).length).toBeGreaterThan(0)
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(13)
    expect(screen.getAllByText('Dans Les 10, moins prioritaire').length).toBeGreaterThan(0)
  })
})
