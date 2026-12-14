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

const refreshSession = vi.fn(async () => {})
// Match précédent : mercredi 9/12 à 19h30, terminé
const previous = match({ id: 'm0', week_key: '2026-12-09', scheduled_at: '2026-12-09T18:30:00Z' })
const app = setApp()

beforeEach(() => {
  Object.values(db).forEach((fn) => fn.mockClear())
  refresh.mockClear()
  refreshSession.mockClear()
  setApp({
    me: me({ is_admin: true }),
    roster: roster([player('ana'), player('bob')]),
    group: { ...app.group, open_days_before: 2, default_open_time: '08:00:00' },
    refreshSession,
    week: { match: m, matches: [previous, m], now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => ['bob'], refresh } as never,
  })
})

const saveButton = () => screen.getByRole('button', { name: 'Enregistrer' }) as HTMLButtonElement
afterEach(cleanup)

describe('Admin : ouverture des disponibilités', () => {
  it('règle commune « X jours avant, à telle heure », enregistrée au clic', async () => {
    render(<AvailabilitySettings match={m} />)
    const days = screen.getByLabelText(/Jours avant le match/) as HTMLInputElement
    const time = screen.getByLabelText(/^À/) as HTMLInputElement
    expect(days.value).toBe('2')
    expect(time.value).toBe('08:00')
    expect(screen.getByText(/Règle commune à tous les matchs/).textContent).toMatch(/lun\. 14 déc\. à 08:00/)
    expect(saveButton().disabled).toBe(true)

    fireEvent.change(days, { target: { value: '1' } })
    fireEvent.change(time, { target: { value: '19:00' } })
    expect(db.update).not.toHaveBeenCalled()
    expect(screen.getByText(/Règle commune à tous les matchs/).textContent).toMatch(/mar\. 15 déc\. à 19:00/)

    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('groups', { open_days_before: 1, default_open_time: '19:00' })
    expect(db.update).not.toHaveBeenCalledWith('matches', expect.anything())
    expect(refresh).toHaveBeenCalledOnce()
    expect(refreshSession).toHaveBeenCalledOnce()
  })

  it('règle un match à part, puis revient à la règle commune', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('checkbox', { name: 'Régler ce match à part' }))
    expect((screen.getByLabelText(/Jours avant le match/) as HTMLInputElement).disabled).toBe(true)
    expect((screen.getByLabelText(/^À/) as HTMLInputElement).disabled).toBe(true)
    const input = screen.getByLabelText(/Ouverture de ce match/) as HTMLInputElement
    fireEvent.change(input, { target: { value: '2026-12-15T09:30' } })
    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches',
      { availability_opens_custom: true, availability_opens_at: '2026-12-15T08:30:00.000Z' })
    expect(db.update).not.toHaveBeenCalledWith('groups', expect.anything())
  })

  it('décocher l’exception remet le match sur la règle commune', async () => {
    const custom = match({ availability_opens_custom: true, availability_opens_at: '2026-12-15T08:30:00Z' })
    setApp({
      me: me({ is_admin: true }), roster: roster([]), refreshSession,
      group: { ...app.group, open_days_before: 2, default_open_time: '08:00:00' },
      week: { match: custom, matches: [previous, custom], now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => [], refresh } as never,
    })
    render(<AvailabilitySettings match={custom} />)
    expect((screen.getByLabelText(/Ouverture de ce match/) as HTMLInputElement).value).toBe('2026-12-15T09:30')
    await user.click(screen.getByRole('checkbox', { name: 'Régler ce match à part' }))
    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches', { availability_opens_custom: false })
  })

  it('exception : libre, même avant la fin du match précédent', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('checkbox', { name: 'Régler ce match à part' }))
    fireEvent.change(screen.getByLabelText(/Ouverture de ce match/), { target: { value: '2026-12-09T20:00' } })
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches',
      { availability_opens_custom: true, availability_opens_at: '2026-12-09T19:00:00.000Z' })
  })

  it('annule une saisie non enregistrée', async () => {
    render(<AvailabilitySettings match={m} />)
    const days = screen.getByLabelText(/Jours avant le match/) as HTMLInputElement
    fireEvent.change(days, { target: { value: '3' } })
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(days.value).toBe('2')
    expect(db.update).not.toHaveBeenCalled()
  })

  it('refuse une règle qui ouvrirait avant la fin du match précédent', () => {
    render(<AvailabilitySettings match={m} />)
    fireEvent.change(screen.getByLabelText(/Jours avant le match/), { target: { value: '7' } })
    expect(screen.getByRole('alert').textContent).toMatch(/avant la fin du match précédent \(mer\. 9 déc\. à 20:30\)/)
    expect(saveButton().disabled).toBe(true)
  })

  it('Ouvrir maintenant ne tient pas compte de l’automatique, même match précédent en cours', async () => {
    const running = match({ id: 'm0', scheduled_at: '2026-12-14T09:30:00Z' }) // fini à 11h30 (Paris)
    setApp({
      me: me({ is_admin: true }), roster: roster([]), refreshSession,
      group: { ...app.group, open_days_before: 2, default_open_time: '08:00:00' },
      week: { match: m, matches: [running, m], now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => [], refresh } as never,
    })
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('tab', { name: 'Ouvrir maintenant' }))
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches', { availability_mode: 'all' })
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
