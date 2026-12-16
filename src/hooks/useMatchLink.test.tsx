// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { match } from '@/test/mockApp'
import { useMatchLink } from './useMatchLink'

const lookup = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: (_c: string, id: string) => ({ maybeSingle: async () => lookup(id) }) }) }),
  },
}))

const M30 = '30303030-0000-4000-8000-000000000030'
const N1 = '11111111-0000-4000-8000-000000000001'
const matches = [
  match({ id: '16161616-0000-4000-8000-000000000016', week_key: '2026-12-16' }),
  match({ id: M30, week_key: '2026-12-30', scheduled_at: '2026-12-30T18:30:00Z' }),
]

function Probe({ week }: { week: Parameters<typeof useMatchLink>[0] }) {
  useMatchLink(week)
  const { pathname, search } = useLocation()
  return <p data-testid="url">{pathname + search}</p>
}

const setup = (url: string) => {
  const week = { loading: false, matches, goToWeek: vi.fn(), selectMatch: vi.fn() }
  render(<MemoryRouter initialEntries={[url]}><Probe week={week} /></MemoryRouter>)
  return week
}

afterEach(cleanup)

describe('lien vers un match (notification touchée)', () => {
  it('affiche la semaine et le match de la notification, puis nettoie l’adresse', async () => {
    const week = setup(`/dispos?match=${M30}`)
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/dispos'))
    expect(week.goToWeek).toHaveBeenCalledWith('2026-12-30')
    expect(week.selectMatch).toHaveBeenCalledWith(M30)
  })

  it('ancienne fonction d’envoi : retrouve le match grâce à la notification', async () => {
    lookup.mockResolvedValue({ data: { match_id: M30 } })
    const week = setup(`/dispos?notif=${N1}`)
    await waitFor(() => expect(week.selectMatch).toHaveBeenCalledWith(M30))
    expect(lookup).toHaveBeenCalledWith(N1)
    expect(week.goToWeek).toHaveBeenCalledWith('2026-12-30')
  })

  it('match disparu (semaine réinitialisée) : reste sur l’onglet sans changer de semaine', async () => {
    const week = setup('/dispos?match=99999999-0000-4000-8000-000000000099')
    await waitFor(() => expect(screen.getByTestId('url').textContent).toBe('/dispos'))
    expect(week.goToWeek).not.toHaveBeenCalled()
  })

  it('sans paramètre : ne fait rien', () => {
    const week = setup('/dispos')
    expect(week.goToWeek).not.toHaveBeenCalled()
    expect(screen.getByTestId('url').textContent).toBe('/dispos')
  })

  it('attend que le groupe de la notification soit ouvert avant d’afficher le match', async () => {
    const week = setup(`/dispos?match=${M30}&group=${N1}`)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByTestId('url').textContent).toBe(`/dispos?match=${M30}&group=${N1}`)
    expect(week.goToWeek).not.toHaveBeenCalled()
  })
})
