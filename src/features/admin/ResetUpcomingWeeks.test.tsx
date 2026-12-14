// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { me, setApp } from '@/test/mockApp'
import { ResetUpcomingWeeks } from './ResetUpcomingWeeks'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: { from_week: '2026-12-23', weeks: ['2026-12-23'], skipped: 0 }, error: null })))
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const user = userEvent.setup()
const refresh = vi.fn(async () => {})

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
beforeEach(() => {
  rpc.mockClear()
  refresh.mockClear()
  // Lundi 14 décembre 2026
  setApp({ me: me({ is_admin: true }), week: { match: null, now: new Date('2026-12-14T10:00:00Z'), refresh } as never })
})
afterEach(cleanup)

describe('Réinitialiser les semaines à venir', () => {
  it('propose par défaut la semaine prochaine et demande confirmation', async () => {
    render(<ResetUpcomingWeeks />)
    expect(screen.getByRole('combobox')).toHaveProperty('value', '2026-12-23')
    expect(screen.getByRole('combobox').textContent).toContain('lundi 14 décembre')
    expect((screen.getByRole('combobox') as HTMLSelectElement).selectedOptions[0]?.textContent).toBe('lundi 21 décembre')
    await user.click(screen.getByRole('button', { name: /Réinitialiser…/ }))
    expect(rpc).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Oui, réinitialiser à partir du 21 décembre/ }))
    expect(rpc).toHaveBeenCalledWith('reset_upcoming_weeks', { p_group_id: 'g1', p_from: '2026-12-21' })
    expect(refresh).toHaveBeenCalled()
  })

  it('n’efface rien si on annule', async () => {
    render(<ResetUpcomingWeeks />)
    await user.click(screen.getByRole('button', { name: /Réinitialiser…/ }))
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Oui, réinitialiser/ })).toBeNull()
  })
})
