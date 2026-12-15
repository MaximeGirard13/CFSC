// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { reminderTargets } from '@/domain/availability'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import type { MatchRow } from '@/types/database.types'
import { AvailabilityTab } from './AvailabilityTab'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const rpc = vi.hoisted(() => vi.fn(async () => ({ data: { recipients: 2 }, error: null })))
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))
// Seul « a » a répondu ; « b » est blessé ; « c » et « d » n'ont rien dit
vi.mock('@/hooks/useAvailabilities', () => ({
  useAvailabilities: () => ({
    loading: false, byPlayer: new Map([['a', 'available']]), setStatus: async () => {},
  }),
}))

const user = userEvent.setup()
const refresh = vi.fn(async () => {})
const now = new Date('2026-12-14T10:00:00Z')
const players = [player('me', { is_admin: true }), player('a'), player('b', { is_injured: true }), player('c'), player('d')]

function show(isAdmin: boolean, overrides: Partial<MatchRow> = {}, early: string[] = []) {
  const current = match({ availability_mode: 'all', ...overrides })
  setApp({
    me: me({ is_admin: isAdmin }), roster: roster(players),
    week: { match: current, matches: [current], weekMatches: [current], weekKey: current.week_key, now, refresh, earlyIds: () => early } as never,
  })
  render(<AvailabilityTab />)
}
const remindButton = () => screen.queryByRole('button', { name: /Relancer ceux qui n’ont pas répondu/ })

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
})
beforeEach(() => {
  rpc.mockClear()
  refresh.mockClear()
})
afterEach(cleanup)

describe('Rappel des dispos', () => {
  it('un membre ne voit pas le bouton', () => {
    show(false)
    expect(remindButton()).toBeNull()
  })

  it('pas de bouton avant l’ouverture des dispos', () => {
    show(true, { availability_mode: 'default', availability_opens_at: '2026-12-15T07:00:00Z' })
    expect(remindButton()).toBeNull()
  })

  it('l’admin relance, après confirmation, ceux qui n’ont pas répondu', async () => {
    show(true)
    expect(screen.getByText('2 joueurs n’ont pas encore répondu.')).toBeTruthy()
    await user.click(remindButton()!)
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.getByText('C, D')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Envoyer le rappel' }))
    expect(rpc).toHaveBeenCalledWith('remind_availability', { p_match_id: 'm1' })
    expect(refresh).toHaveBeenCalled()
  })

  it('un seul rappel toutes les 3 heures', () => {
    show(true, { availability_reminded_at: '2026-12-14T09:00:00Z' })
    expect(remindButton()).toHaveProperty('disabled', true)
    expect(screen.getByText('Dernier rappel à 10:00. Prochain possible à 13:00.')).toBeTruthy()
  })

  it('bouton grisé quand tout le monde a répondu', () => {
    show(true, { availability_mode: 'players' }, ['a'])
    expect(remindButton()).toHaveProperty('disabled', true)
    expect(screen.getByText('Tout le monde a répondu.')).toBeTruthy()
  })
})

describe('reminderTargets', () => {
  const rows = [
    { player: { id: 'me' }, status: 'none' as const },
    { player: { id: 'a' }, status: 'available' as const },
    { player: { id: 'b' }, status: 'injured' as const },
    { player: { id: 'c' }, status: 'none' as const },
  ]
  it('ouvert à tous : ceux sans réponse, sauf moi', () => {
    expect(reminderTargets(match({ availability_mode: 'all' }), rows, 'me', [], now)).toEqual(['c'])
  })
  it('Sélection : seulement les joueurs cochés', () => {
    expect(reminderTargets(match({ availability_mode: 'players' }), rows, 'me', ['a'], now)).toEqual([])
  })
})
