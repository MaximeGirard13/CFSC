// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, me, setApp } from '@/test/mockApp'
import { CancelledMatches } from './CancelledMatches'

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
const now = new Date('2026-12-14T10:00:00Z')
const cancelled = match({ cancelled_at: '2026-12-13T10:00:00Z' })
const app = setApp()

const show = (matches: ReturnType<typeof match>[], weekMatches: ReturnType<typeof match>[] = [], isAdmin = true) => {
  setApp({
    me: me({ is_admin: isAdmin }),
    group: { ...app.group, max_matches_per_week: 1 },
    week: { matches, weekMatches, weekKey: '2026-12-16', now, refresh, selectMatch } as never,
  })
  return render(<CancelledMatches />)
}

beforeEach(() => {
  Object.values(db).forEach((fn) => fn.mockClear())
  refresh.mockClear()
  selectMatch.mockClear()
})
afterEach(cleanup)

describe('Dispos : rétablir un match annulé', () => {
  it('un membre voit l’annulation mais pas le bouton', () => {
    show([cancelled], [], false)
    expect(screen.getByText('Match annulé')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Rétablir le match/ })).toBeNull()
  })

  it('ne montre rien sans match annulé à venir', () => {
    const { container } = show([match(), match({ id: 'old', cancelled_at: '2026-12-01T00:00:00Z', scheduled_at: '2026-12-09T18:30:00Z', week_key: '2026-12-16' })])
    expect(container.innerHTML).toBe('')
  })

  it('remet le match actif après confirmation', async () => {
    show([cancelled])
    await user.click(screen.getByRole('button', { name: /Rétablir le match/ }))
    expect(screen.getByText(/redevient actif et le groupe est prévenu/)).toBeTruthy()
    const buttons = screen.getAllByRole('button', { name: /Rétablir le match/ })
    await user.click(buttons.at(-1)!)
    await vi.waitFor(() => expect(selectMatch).toHaveBeenCalledWith('m1'))
    expect(db.update).toHaveBeenCalledWith('matches', { cancelled_at: null })
    expect(db.eq).toHaveBeenCalledWith('id', 'm1')
    expect(refresh).toHaveBeenCalled()
  })

  it('ne touche à rien si on garde l’annulation', async () => {
    show([cancelled])
    await user.click(screen.getByRole('button', { name: /Rétablir le match/ }))
    await user.click(screen.getByRole('button', { name: 'Laisser annulé' }))
    expect(db.update).not.toHaveBeenCalled()
  })

  it('bloque si la semaine a déjà son maximum de matchs', () => {
    show([cancelled, match({ id: 'm2' })], [match({ id: 'm2' })])
    expect((screen.getByRole('button', { name: /Rétablir le match/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/annule l’autre match d’abord/)).toBeTruthy()
  })
})
