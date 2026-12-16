// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import { match, player, roster, setApp } from '@/test/mockApp'
import type { HistoryRow, MvpVoteRow } from '@/types/database.types'
import HistoryTab from './HistoryTab'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const hooks = vi.hoisted(() => ({ history: {} as object }))
vi.mock('@/hooks/useHistory', () => ({ useHistory: () => hooks.history }))

const snap = (...keys: string[]) => keys.map((key) => ({ key, name: key.toUpperCase() }))

function entry(id: string, t: number | null, n: number | null, over: Partial<HistoryRow> = {}): HistoryRow {
  return {
    id, group_id: 'g1', match_id: `m-${id}`, week_key: '2026-12-09', played_at: '2026-12-09T18:30:00Z',
    title: `Compo ${id}`, turquoise: snap('me', 'a'), noire: snap('b', 'c'),
    score_turquoise: t, score_noire: n, author_player_id: 'a', author_name: 'A', voters: [],
    archived_by: null, archived_at: '2026-12-10T00:00:00Z', ...over,
  }
}

function show(history: HistoryRow[], mvpVotes: MvpVoteRow[] = [], mvp = false, now?: Date,
  players = [player('me'), player('a'), player('b'), player('c')]) {
  const app = setApp({ roster: roster(players) })
  Object.assign(app.group, { mvp_vote_enabled: mvp })
  Object.assign(app.week, { matches: [match()], goToWeek: vi.fn(), selectMatch: vi.fn(), ...(now && { now }) })
  hooks.history = { loading: false, history, mvpVotes, videos: [] }
  render(<MemoryRouter><ToastProvider><HistoryTab /></ToastProvider></MemoryRouter>)
}

afterEach(cleanup)

describe('Historique : noms à jour', () => {
  it('affiche le surnom actuel des joueurs, du proposeur et des votants, pas celui de l’archivage', () => {
    show([entry('1', 5, 3, {
      author_name: 'Ancien prénom', voters: [{ key: 'b', name: 'Ancien surnom' }, { key: 'guest:Zed', name: 'Zed' }],
    })], [], false, undefined,
    [player('me'), player('a', { nickname: 'Nouveau A' }), player('b', { nickname: 'Nouveau B' }), player('c')])
    expect(screen.getByText(/« Compo 1 » par Nouveau A · Votes : Nouveau B, Zed/)).toBeTruthy()
    expect(screen.getAllByText('Nouveau B').length).toBeGreaterThan(0)
    expect(screen.queryByText(/Ancien/)).toBeNull()
  })

  it('garde le nom enregistré pour un joueur qui n’est plus dans le groupe', () => {
    show([entry('1', 5, 3, { author_player_id: 'x', author_name: 'Parti', voters: [{ key: 'y', name: 'Absent' }] })])
    expect(screen.getByText(/par Parti · Votes : Absent/)).toBeTruthy()
  })
})

describe('Historique : maillots', () => {
  it('affiche le score sur chaque maillot et désigne le vainqueur', () => {
    show([entry('1', 5, 3)])
    expect(screen.getByRole('img', { name: 'Maillot Turquoises : 5 buts' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Maillot Noirs : 3 buts' })).toBeTruthy()
    expect(screen.getByText('Victoire des Turquoises')).toBeTruthy()
  })

  it('signale un match nul ou un score manquant', () => {
    show([entry('1', 2, 2), entry('2', null, null, { played_at: '2026-12-02T18:30:00Z' })])
    expect(screen.getByText('Match nul')).toBeTruthy()
    fireEvent.click(screen.getByRole('heading', { name: /2 décembre 2026/ }))
    expect(screen.getByText('Score non saisi')).toBeTruthy()
  })

  it('fait le bilan des couleurs et de mes maillots', () => {
    show([entry('1', 5, 3), entry('2', 1, 4, { turquoise: snap('a'), noire: snap('me', 'b') }), entry('3', 2, 2)])
    const summary = screen.getByRole('heading', { name: 'Bilan des maillots' }).closest('section')!
    expect(within(summary).getByText('3 matchs avec score')).toBeTruthy()
    expect(within(summary).getByRole('img', { name: 'Turquoises : 1 victoire' })).toBeTruthy()
    expect(within(summary).getByRole('img', { name: 'Noirs : 1 victoire' })).toBeTruthy()
    expect(within(summary).getByText('1 V · 1 N · 0 D', { exact: false })).toBeTruthy()
    expect(within(summary).getByText('1 V · 0 N · 0 D', { exact: false })).toBeTruthy()
  })

  it('cache le bilan tant qu’aucun score n’est saisi', () => {
    show([entry('1', null, null)])
    expect(screen.queryByText('Bilan des maillots')).toBeNull()
  })

  it('met un trophée à côté de l’homme du match', () => {
    const vote = (voter: string, voted: string) =>
      ({ match_id: 'm-1', voter_player_id: voter, voted_player_id: voted, created_at: '' })
    show([entry('1', 5, 3)], [vote('a', 'b'), vote('me', 'b')], true)
    expect(screen.getAllByLabelText('Homme du match')).toHaveLength(1)
  })

  it.each([
    ['2026-12-16T22:59:00Z', true],
    ['2026-12-16T23:00:00Z', false],
  ])('vote homme du match à %s : ouvert = %s (minuit à Paris)', (now, open) => {
    show([entry('1', 5, 3, { played_at: '2026-12-16T18:30:00Z' })], [], true, new Date(now))
    expect(!!screen.queryByLabelText('Mon vote pour l’homme du match')).toBe(open)
    expect(!!screen.queryByText(/clos à minuit/)).toBe(!open)
  })
})

describe('Historique : carte de match', () => {
  it('score et actions avant les vidéos', () => {
    const app = setApp({ roster: roster([player('me'), player('a'), player('b'), player('c')]) })
    Object.assign(app.week, { matches: [match()], goToWeek: vi.fn(), selectMatch: vi.fn() })
    hooks.history = {
      loading: false, history: [entry('1', 5, 3)], mvpVotes: [],
      videos: [{ id: 'v', match_id: 'm-1', label: 'Caméra 1 · Partie 1', url: 'https://youtu.be/aaaaaaaaaaa', position: 0, created_at: '' }],
    }
    render(<MemoryRouter><ToastProvider><HistoryTab /></ToastProvider></MemoryRouter>)
    const actions = screen.getByRole('button', { name: 'Voir cette semaine' })
    const videos = screen.getByRole('button', { name: /Vidéos du match/ })
    expect(actions.compareDocumentPosition(videos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('Historique : replier et chercher par date', () => {
  const three = () => [
    entry('1', 5, 3, { played_at: '2026-12-09T18:30:00Z' }),
    entry('2', 1, 4, { played_at: '2026-12-02T18:30:00Z' }),
    entry('3', null, null, { played_at: '2026-11-25T18:30:00Z' }),
  ]

  it('déplie le dernier match, replie les autres avec le score en petit', () => {
    show(three())
    const toggles = screen.getAllByRole('button', { expanded: true })
      .concat(screen.getAllByRole('button', { expanded: false }))
      .filter((b) => b.querySelector('h2'))
    expect(toggles).toHaveLength(3)
    expect(screen.getAllByRole('button', { name: 'Voir cette semaine' })).toHaveLength(1)
    expect(screen.getByLabelText('Score : Turquoises 1, Noirs 4')).toBeTruthy()
    fireEvent.click(screen.getByRole('heading', { name: /2 décembre 2026/ }))
    expect(screen.getAllByRole('button', { name: 'Voir cette semaine' })).toHaveLength(2)
    fireEvent.click(screen.getByRole('heading', { name: /9 décembre 2026/ }))
    expect(screen.getAllByRole('button', { name: 'Voir cette semaine' })).toHaveLength(1)
  })

  it('filtre les matchs par date et s’efface', () => {
    show(three())
    const input = screen.getByLabelText('Chercher un match par date')
    fireEvent.change(input, { target: { value: '2026-11-25' } })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent))
      .toEqual(expect.arrayContaining([expect.stringMatching(/25 novembre 2026/)]))
    expect(screen.queryByRole('heading', { name: /9 décembre 2026/ })).toBeNull()
    expect(screen.getByText('Score non saisi')).toBeTruthy() // déplié
    fireEvent.change(input, { target: { value: '2026-11-18' } })
    expect(screen.getByText('Aucun match le 18 novembre.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Effacer' }))
    expect(screen.getByRole('heading', { name: /9 décembre 2026/ })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /25 novembre 2026/ })).toBeTruthy()
  })
})
