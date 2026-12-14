// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import { AvailabilitySettings } from './AvailabilitySettings'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const db = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn(), insert: vi.fn(), remove: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => ({
      update: (patch: unknown) => {
        db.update(table, patch)
        return { eq: async (...args: unknown[]) => (db.eq(...args), { data: null, error: null }) }
      },
      insert: async (rows: unknown) => (db.insert(table, rows), { data: null, error: null }),
      delete: () => ({ match: async (filter: unknown) => (db.remove(table, filter), { data: null, error: null }) }),
    }),
  },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const user = userEvent.setup()
const refresh = vi.fn(async () => {})
// Ouverture prévue le lundi 14/12 à 12:00, heure de Paris
const m = match({ availability_opens_at: '2026-12-14T11:00:00Z' })

beforeEach(() => {
  Object.values(db).forEach((fn) => fn.mockClear())
  refresh.mockClear()
  setApp({
    me: me({ is_admin: true }),
    roster: roster([player('ana'), player('bob')]),
    week: { match: m, now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => ['bob'], refresh } as never,
  })
})

const saveButton = () => screen.getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement
afterEach(cleanup)

describe('Admin : ouverture des disponibilités', () => {
  it('n’enregistre la date qu’au clic sur le bouton', async () => {
    render(<AvailabilitySettings match={m} />)
    const input = screen.getByLabelText(/Date d’ouverture/) as HTMLInputElement
    const save = saveButton()
    expect(input.value).toBe('2026-12-14T12:00')
    expect(save.disabled).toBe(true)

    fireEvent.change(input, { target: { value: '2026-12-15T09:30' } })
    fireEvent.blur(input)
    expect(db.update).not.toHaveBeenCalled()
    expect(save.disabled).toBe(false)

    await user.click(save)
    expect(db.update).toHaveBeenCalledWith('matches', { availability_opens_at: '2026-12-15T08:30:00.000Z' })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('annule une saisie non enregistrée', async () => {
    render(<AvailabilitySettings match={m} />)
    const input = screen.getByLabelText(/Date d’ouverture/) as HTMLInputElement
    fireEvent.change(input, { target: { value: '2026-12-15T09:30' } })
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(input.value).toBe('2026-12-14T12:00')
    expect(db.update).not.toHaveBeenCalled()
  })

  it('ne change pas de mode avant le clic sur Enregistrer', async () => {
    render(<AvailabilitySettings match={m} />)
    expect(saveButton().disabled).toBe(true)

    await user.click(screen.getByRole('tab', { name: 'Ouvrir maintenant' }))
    expect(screen.getByRole('tab', { name: 'Ouvrir maintenant' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('status').textContent).toMatch(/non enregistrées/)
    expect(db.update).not.toHaveBeenCalled()

    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches', { availability_mode: 'all' })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('indique qui reçoit la notification selon le mode', async () => {
    render(<AvailabilitySettings match={m} />)
    expect(screen.getByText(/Tout le groupe est prévenu à l’heure d’ouverture/)).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Sélection' }))
    expect(screen.getByText(/Seuls les joueurs cochés sont prévenus/)).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Ouvrir maintenant' }))
    expect(screen.getByText(/Tout le groupe est prévenu dès l’enregistrement/)).toBeTruthy()
  })

  it('annule un changement de mode', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('tab', { name: 'Sélection' }))
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.getByRole('tab', { name: 'Automatique' }).getAttribute('aria-selected')).toBe('true')
    expect(saveButton().disabled).toBe(true)
    expect(db.update).not.toHaveBeenCalled()
  })

  it('enregistre la sélection de joueurs avec le mode', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('tab', { name: 'Sélection' }))
    const ana = screen.getByRole('checkbox', { name: 'ANA' }) as HTMLInputElement
    const bob = screen.getByRole('checkbox', { name: 'BOB' }) as HTMLInputElement
    expect(bob.checked).toBe(true)
    await user.click(ana)
    await user.click(bob)
    expect(db.insert).not.toHaveBeenCalled()
    expect(db.remove).not.toHaveBeenCalled()

    await user.click(saveButton())
    expect(db.insert).toHaveBeenCalledWith('match_early_access', [{ match_id: 'm1', player_id: 'ana' }])
    expect(db.remove).toHaveBeenCalledWith('match_early_access', { match_id: 'm1', player_id: 'bob' })
    expect(db.update).toHaveBeenCalledWith('matches', { availability_mode: 'players' })
    expect(refresh).toHaveBeenCalledOnce()
  })
})
