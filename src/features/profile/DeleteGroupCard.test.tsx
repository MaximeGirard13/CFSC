// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GroupDeletionBanner } from '@/components/layout/GroupDeletionBanner'
import { me, setApp } from '@/test/mockApp'
import type { GroupRow } from '@/types/database.types'
import { DeleteGroupCard } from './DeleteGroupCard'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
const db = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: async (...args: unknown[]) => (db.rpc(...args), { data: null, error: null }) },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const user = userEvent.setup()
const app = setApp()
const group = { ...app.group, name: 'Classico Social Club', deletion_scheduled_for: null } as GroupRow
const frozen = { ...group, deletion_scheduled_for: '2027-01-15T09:00:00Z' } as GroupRow

beforeEach(() => db.rpc.mockClear())
afterEach(cleanup)

describe('supprimer le groupe', () => {
  it('admin ordinaire et membres : pas de carte', () => {
    setApp({ group, me: me({ is_admin: true }) })
    expect(render(<DeleteGroupCard />).container.innerHTML).toBe('')
  })

  it('président : nom à taper, confirmation, puis suppression dans 30 jours', async () => {
    setApp({ group, me: me({ is_president: true }) })
    render(<DeleteGroupCard />)
    const button = screen.getByRole('button', { name: 'Supprimer le groupe' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    await user.type(screen.getByRole('textbox'), 'classico social club')
    expect(button.disabled).toBe(false)
    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'Supprimer dans 30 jours' }))
    await vi.waitFor(() => expect(db.rpc).toHaveBeenCalledWith('request_group_deletion',
      { p_group_id: 'g1', p_confirm_name: 'classico social club' }))
  })

  it('suppression prévue : l’administrateur principal peut annuler', async () => {
    setApp({ group: frozen, me: me({ is_admin: true, is_protected_default: true }) })
    render(<DeleteGroupCard />)
    await user.click(screen.getByRole('button', { name: 'Annuler la suppression' }))
    await vi.waitFor(() => expect(db.rpc).toHaveBeenCalledWith('cancel_group_deletion', { p_group_id: 'g1' }))
  })

  it('bandeau pour tous les membres pendant le délai', () => {
    setApp({ group: frozen, me: me() })
    render(<GroupDeletionBanner />)
    expect(screen.getByRole('alert').textContent).toMatch(/va être supprimé le .*15 janvier/)
    cleanup()
    setApp({ group, me: me() })
    expect(render(<GroupDeletionBanner />).container.innerHTML).toBe('')
  })
})
