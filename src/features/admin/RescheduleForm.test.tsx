// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, me, setApp } from '@/test/mockApp'
import { RescheduleForm } from './RescheduleForm'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const db = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      update: (patch: unknown) => {
        db.update(table, patch)
        return { eq: async (...args: unknown[]) => (db.eq(...args), { data: null, error: null }) }
      },
    }),
  },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const user = userEvent.setup()
const refresh = vi.fn(async () => {})
const selectMatch = vi.fn()
const app = setApp()

const show = (current: ReturnType<typeof match>, weekMatches: ReturnType<typeof match>[] = []) => {
  setApp({
    me: me({ is_admin: true }),
    group: { ...app.group, max_matches_per_week: 1 },
    week: { match: current, weekMatches, now: new Date('2026-12-14T10:00:00Z'), refresh, selectMatch } as never,
  })
  return render(<RescheduleForm match={current} />)
}

beforeEach(() => {
  Object.values(db).forEach((fn) => fn.mockClear())
  refresh.mockClear()
  selectMatch.mockClear()
})
afterEach(cleanup)

describe('Admin : date et heure du match, annulation puis rétablissement', () => {
  it('annule après confirmation et garde ce match affiché', async () => {
    show(match())
    await user.click(screen.getByRole('button', { name: 'Annuler le match' }))
    expect(screen.getByText(/Le groupe sera prévenu/)).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: 'Annuler le match' })
    await user.click(buttons.at(-1)!)
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(selectMatch).toHaveBeenCalledWith('m1')
    expect(db.update).toHaveBeenCalledWith('matches', { cancelled_at: expect.any(String) })
  })

  it('match annulé : « Rétablir le match » à la place de « Annuler le match »', async () => {
    show(match({ cancelled_at: '2026-12-13T10:00:00Z' }))
    expect(screen.queryByRole('button', { name: 'Annuler le match' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Rétablir le match/ }))
    expect(screen.getByText(/redevient actif et le groupe est prévenu/)).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: /Rétablir le match/ })
    await user.click(buttons.at(-1)!)
    await vi.waitFor(() => expect(db.update).toHaveBeenCalledWith('matches', { cancelled_at: null }))
  })

  it('rétablir est grisé si la semaine a déjà son maximum de matchs actifs', () => {
    show(match({ cancelled_at: '2026-12-13T10:00:00Z' }), [match({ id: 'm2' })])
    expect((screen.getByRole('button', { name: /Rétablir le match/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('match 2 annulé : pas de « Rétablir le match »', () => {
    show(match({ cancelled_at: '2026-12-13T10:00:00Z', slot: 2 }))
    expect(screen.queryByRole('button', { name: /Rétablir/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Annuler le match' })).toBeNull()
  })
})
