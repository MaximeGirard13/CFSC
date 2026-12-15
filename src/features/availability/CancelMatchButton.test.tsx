// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, me, setApp } from '@/test/mockApp'
import { CancelMatchButton } from './CancelMatchButton'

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
const app = setApp()

const show = (isAdmin: boolean, now = new Date('2026-12-14T10:00:00Z'), current = match()) => {
  setApp({ me: me({ is_admin: isAdmin }), week: { ...app.week, match: current, now, refresh } as never })
  return render(<CancelMatchButton match={current} />)
}
const button = () => screen.queryByRole('button', { name: /Annuler ce match/ })

beforeEach(() => {
  Object.values(db).forEach((fn) => fn.mockClear())
  refresh.mockClear()
})
afterEach(cleanup)

describe('Dispos : annuler un match', () => {
  it('un membre ne voit pas le bouton', () => {
    show(false)
    expect(button()).toBeNull()
  })

  it('pas de bouton une fois le match commencé', () => {
    show(true, new Date('2026-12-16T19:00:00Z'))
    expect(button()).toBeNull()
  })

  it('l’admin annule ce match-là après confirmation', async () => {
    show(true)
    await user.click(button()!)
    expect(screen.getByText(/le groupe est prévenu/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Annuler le match' }))
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(db.update).toHaveBeenCalledWith('matches', { cancelled_at: expect.any(String) })
    expect(db.eq).toHaveBeenCalledWith('id', 'm1')
  })

  it('ne touche à rien si on garde le match', async () => {
    show(true)
    await user.click(button()!)
    await user.click(screen.getByRole('button', { name: 'Garder le match' }))
    expect(db.update).not.toHaveBeenCalled()
  })
})
