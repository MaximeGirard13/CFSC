// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { me, player, roster, setApp } from '@/test/mockApp'
import type { GroupRow } from '@/types/database.types'
import { LeaveGroupCard } from './LeaveGroupCard'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
const db = vi.hoisted(() => ({ rpc: vi.fn(), signOut: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (...args: unknown[]) => (db.rpc(...args), { data: null, error: null }),
    auth: { signOut: async (...args: unknown[]) => db.signOut(...args) },
  },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))
vi.mock('@/lib/avatars', () => ({ removeAvatarFile: async () => {} }))

const user = userEvent.setup()
const csc = { id: 'g1', name: 'Classico Social Club' } as GroupRow
const test = { id: 'g2', name: 'Groupe test' } as GroupRow
const show = () => render(<MemoryRouter><LeaveGroupCard /></MemoryRouter>)

beforeEach(() => { db.rpc.mockClear(); db.signOut.mockClear() })
afterEach(cleanup)

describe('quitter le groupe', () => {
  it('membre de deux groupes : confirmation, départ, puis passage sur l’autre groupe', async () => {
    const selectGroup = vi.fn()
    setApp({ group: csc, groups: [csc, test], selectGroup })
    show()
    await user.click(screen.getByRole('button', { name: 'Quitter ce groupe' }))
    expect(screen.getByText(/tu passeras sur « Groupe test »/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Quitter le groupe' }))
    await vi.waitFor(() => expect(selectGroup).toHaveBeenCalledWith('g2'))
    expect(db.rpc).toHaveBeenCalledWith('leave_group', { p_group_id: 'g1' })
    expect(db.signOut).not.toHaveBeenCalled()
  })

  it('seul groupe : prévient que le compte sera supprimé, puis déconnecte', async () => {
    setApp({ group: csc, groups: [csc] })
    show()
    await user.click(screen.getByRole('button', { name: 'Quitter ce groupe' }))
    expect(screen.getByText(/ton compte de connexion sera supprimé aussi/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Quitter le groupe' }))
    await vi.waitFor(() => expect(db.signOut).toHaveBeenCalled())
  })

  it('administrateur principal : renvoyé vers « Supprimer le groupe »', () => {
    setApp({ group: csc, me: me({ is_admin: true, is_protected_default: true }) })
    show()
    expect(screen.queryByRole('button', { name: 'Quitter ce groupe' })).toBeNull()
    expect(screen.getByText(/utilise « Supprimer le groupe »/)).toBeTruthy()
  })

  it('président : doit transmettre son titre', () => {
    setApp({ group: csc, me: me({ is_president: true }) })
    show()
    expect(screen.getByText(/transmets-le d’abord/)).toBeTruthy()
  })

  it('dernier administrateur : doit en nommer un autre ; possible s’il y en a un deuxième', () => {
    const admin = me({ is_admin: true })
    setApp({ group: csc, me: admin, roster: roster([player('me', { is_admin: true })]) })
    show()
    expect(screen.getByText(/dernier administrateur/)).toBeTruthy()
    cleanup()
    setApp({ group: csc, me: admin, roster: roster([player('me', { is_admin: true }), player('b', { is_admin: true })]) })
    show()
    expect(screen.getByRole('button', { name: 'Quitter ce groupe' })).toBeTruthy()
  })
})
