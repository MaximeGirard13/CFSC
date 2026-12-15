// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemberEditor } from '@/features/group/MemberEditor'
import { MemberList } from '@/features/group/MemberList'
import { me, player, roster, setApp } from '@/test/mockApp'
import type { GroupRow } from '@/types/database.types'
import { PresidentCard } from './PresidentCard'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('@/hooks/useHistory', () => ({ useHistory: () => ({ history: [] }) }))
const db = vi.hoisted(() => ({ rpc: vi.fn(), update: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (...args: unknown[]) => (db.rpc(...args), { data: null, error: null }),
    from: () => ({
      update: (patch: unknown) => (db.update(patch), { eq: async () => ({ data: null, error: null }) }),
    }),
  },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const user = userEvent.setup()
const app = setApp()
const group = { ...app.group, short_name: 'CFSC' } as GroupRow
const matthieu = player('p1', { first_name: 'Matthieu', last_name: 'Hymonnet', is_president: true })
const alex = player('p2', { first_name: 'Alex', is_president: false })

beforeEach(() => Object.values(db).forEach((fn) => fn.mockClear()))
afterEach(cleanup)

describe('titre de président', () => {
  it('s’affiche dans la liste des membres', () => {
    setApp({ group, me: me(), roster: roster([matthieu, alex]), week: { match: null, now: new Date('2026-12-14T10:00:00Z') } })
    render(<MemberList />)
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(within(rows[0]!).getByText('PRÉSIDENT CFSC')).toBeTruthy()
    expect(within(rows[1]!).queryByText('PRÉSIDENT CFSC')).toBeNull()
  })

  it('admin principal : nomme un autre membre depuis sa fiche, via la fonction dédiée', async () => {
    setApp({ group, me: me({ is_admin: true, is_protected_default: true }), roster: roster([matthieu, alex]) })
    render(<MemberEditor playerId="p2" onClose={() => {}} />)
    expect(screen.queryByText(/Matthieu perdra le titre/)).toBeNull()
    await user.click(screen.getByRole('switch', { name: 'Président CFSC' }))
    expect(screen.getByText(/Matthieu perdra le titre/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await vi.waitFor(() => expect(db.rpc).toHaveBeenCalledWith('set_president', { p_group_id: 'g1', p_player_id: 'p2' }))
    expect(db.update.mock.calls[0]?.[0]).not.toHaveProperty('is_president')
  })

  it('obligatoire : pas de retrait du titre ni du groupe pour le président en place', async () => {
    setApp({ group, me: me({ is_admin: true, is_protected_default: true }), roster: roster([matthieu, alex]) })
    render(<MemberEditor playerId="p1" onClose={() => {}} />)
    const toggle = await screen.findByRole('switch', { name: 'Président CFSC' }) as HTMLButtonElement
    expect(toggle.disabled).toBe(true)
    expect(screen.getByText(/Titre obligatoire/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Retirer du groupe' })).toBeNull()
    expect(screen.getByText(/tant qu’il n’a pas transmis son titre/)).toBeTruthy()
  })

  it('admin ordinaire : pas d’option président dans la fiche', () => {
    setApp({ group, me: me({ is_admin: true }), roster: roster([matthieu, alex]) })
    render(<MemberEditor playerId="p2" onClose={() => {}} />)
    expect(screen.getByRole('switch', { name: 'Administrateur' })).toBeTruthy()
    expect(screen.queryByRole('switch', { name: /Président/ })).toBeNull()
  })

  it('admin principal : pas d’option avant la migration 041', () => {
    const { is_president: _, ...old } = alex
    setApp({ group, me: me({ is_admin: true, is_protected_default: true }), roster: roster([old as typeof alex]) })
    render(<MemberEditor playerId="p2" onClose={() => {}} />)
    expect(screen.queryByRole('switch', { name: /Président/ })).toBeNull()
  })

  it('président : transmet son titre après confirmation', async () => {
    setApp({ group, me: me({ id: 'p1', is_president: true }), roster: roster([matthieu, alex]) })
    render(<PresidentCard />)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Nouveau président' }), 'p2')
    await user.click(screen.getByRole('button', { name: 'Transmettre le titre' }))
    expect(screen.getByText(/Alex deviendra Président CFSC/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Transmettre' }))
    await vi.waitFor(() => expect(db.rpc).toHaveBeenCalledWith('set_president', { p_group_id: 'g1', p_player_id: 'p2' }))
  })

  it('les autres membres ne voient pas la carte', () => {
    setApp({ group, me: me({ is_president: false }), roster: roster([matthieu, alex]) })
    const { container } = render(<PresidentCard />)
    expect(container.innerHTML).toBe('')
  })
})
