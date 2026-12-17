// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JoinGroupForm, type JoinInitial } from './JoinGroupForm'

const db = vi.hoisted(() => ({ claimable: [] as unknown[], rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (name: string, args: unknown) => {
      db.rpc(name, args)
      return Promise.resolve({ data: name === 'list_claimable_players' ? db.claimable : 'group-1', error: null })
    },
  },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const user = userEvent.setup()
const initial: JoinInitial = { firstName: 'Cyril', lastName: 'Viaud', nickname: '', birthDate: '', position: 'Défenseur' }
const cyril = { id: 'fiche-cyril', first_name: 'Cyril', nickname: null, position: 'Polyvalent', has_last_name: false, has_birth_date: false }

const show = async () => {
  const onJoined = vi.fn(async () => {})
  render(<JoinGroupForm initial={initial} initialCode="ABCDEFGH" onJoined={onJoined} />)
  return onJoined
}
const joinCall = () => db.rpc.mock.calls.find(([name]) => name === 'join_group')?.[1] as Record<string, unknown>

beforeEach(() => {
  db.rpc.mockClear()
  db.claimable = []
})
afterEach(cleanup)

describe('JoinGroupForm', () => {
  it('sans fiche préparée : pas de question, inscription directe', async () => {
    const onJoined = await show()
    await new Promise((r) => setTimeout(r, 500))
    expect(screen.queryByText('Tu es déjà dans la liste ?')).toBeNull()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Rejoindre le groupe' }))
    expect(onJoined).toHaveBeenCalledWith('group-1')
    expect(joinCall()).toMatchObject({ p_claim_player_id: null, p_first_name: 'Cyril' })
  })

  it('avec une fiche préparée : le joueur doit choisir avant de continuer', async () => {
    db.claimable = [cyril]
    await show()
    const select = (await screen.findByText('Choisis ta fiche…', {}, { timeout: 2000 })).closest('select')!
    expect((select as HTMLSelectElement).value).toBe('')
    expect(screen.queryByRole('button', { name: 'Rejoindre le groupe' })).toBeNull()
    await user.selectOptions(select, 'fiche-cyril')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Rejoindre le groupe' }))
    expect(joinCall()).toMatchObject({ p_claim_player_id: 'fiche-cyril' })
  })

  it('« Je ne suis pas dans la liste » crée une nouvelle fiche', async () => {
    db.claimable = [cyril]
    await show()
    const select = (await screen.findByText('Choisis ta fiche…', {}, { timeout: 2000 })).closest('select')!
    await user.selectOptions(select, 'new')
    expect(screen.getByLabelText('Prénom')).toBeTruthy()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Rejoindre le groupe' }))
    expect(joinCall()).toMatchObject({ p_claim_player_id: null, p_first_name: 'Cyril' })
  })
})
