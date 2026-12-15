// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { match, setApp } from '@/test/mockApp'
import { WeekSelector } from './WeekSelector'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const show = (week: Record<string, unknown>) => {
  setApp({ week: { weekKey: '2026-12-16', now: new Date('2026-12-14T10:00:00Z'), isHomeWeek: true, ...week } as never })
  return render(<MemoryRouter initialEntries={['/dispos']}><WeekSelector /></MemoryRouter>)
}
afterEach(cleanup)

describe('Bandeau de la semaine', () => {
  it('badges dans l’ordre chronologique, avec leur numéro de match', () => {
    const m1 = match()
    const m2 = match({ id: 'm2', slot: 2, scheduled_at: '2026-12-15T18:30:00Z' })
    show({ match: m1, weekMatches: [m2, m1], weekShownMatches: [m2, m1] })
    const chips = screen.getAllByRole('button', { name: /^Match/ })
    expect(chips.map((c) => c.textContent?.slice(0, 7))).toEqual(['Match 2', 'Match 1'])
  })

  it('seul match de la semaine annulé : affiché barré et « Annulé »', () => {
    const m1 = match({ cancelled_at: '2026-12-13T10:00:00Z' })
    show({ match: undefined, weekMatches: [], weekShownMatches: [m1] })
    expect(screen.getByRole('button', { name: /^mer\. 16 déc\. 19:30.*annulé/ })).toBeTruthy()
    expect(screen.queryByText(/Match 1/)).toBeNull()
    expect(screen.getByText('Annulé')).toBeTruthy()
    expect(screen.queryByText('Aucun match')).toBeNull()
  })

  it('titre « Semaine du … »', () => {
    show({ match: match(), weekMatches: [], weekShownMatches: [] })
    expect(screen.getByText('Semaine du 14 au 20 déc. 2026')).toBeTruthy()
    expect(screen.queryByText(/Coup d’envoi/)).toBeNull()
  })
})
