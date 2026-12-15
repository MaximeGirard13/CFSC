// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import { AvailabilitySettings } from './AvailabilitySettings'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const db = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn(), insert: vi.fn(), remove: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (name: string, args: unknown) => (db.rpc(name, args), { data: 'sent', error: null }),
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
  it('rappelle le réglage par défaut (Réglages) et la date d’ouverture de ce match', () => {
    render(<AvailabilitySettings match={m} />)
    expect(screen.queryByLabelText(/Jours avant le match/)).toBeNull()
    expect(screen.getByText(/Réglage par défaut : 2 jours avant à 08:00/).textContent).toMatch(/lun\. 14 déc\. à 08:00/)
    expect(saveButton().disabled).toBe(true)
  })

  it('règle un match à part, puis revient à la règle commune', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('checkbox', { name: 'Régler ce match à part' }))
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

  it('affiche la fin du match précédent quand la règle tomberait avant', () => {
    setApp({
      me: me({ is_admin: true }), roster: roster([]), refreshSession,
      group: { ...app.group, open_days_before: 7, default_open_time: '08:00:00' },
      week: { match: m, matches: [previous, m], now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => [], refresh } as never,
    })
    render(<AvailabilitySettings match={m} />)
    expect(screen.getByText(/Réglage par défaut/).textContent).toMatch(/mer\. 9 déc\. à 20:30 \(fin du match précédent\)/)
  })

  it('Ouvrir maintenant ne tient pas compte de l’automatique, même match précédent en cours', async () => {
    const running = match({ id: 'm0', scheduled_at: '2026-12-14T09:30:00Z' }) // fini à 11h30 (Paris)
    setApp({
      me: me({ is_admin: true }), roster: roster([]), refreshSession,
      group: { ...app.group, open_days_before: 2, default_open_time: '08:00:00' },
      week: { match: m, matches: [running, m], now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => [], refresh } as never,
    })
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('radio', { name: /^Ouvrir maintenant/ }))
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches', { availability_mode: 'all' })
  })

  it('ne change pas de mode avant le clic sur Enregistrer', async () => {
    render(<AvailabilitySettings match={m} />)
    expect(saveButton().disabled).toBe(true)

    await user.click(screen.getByRole('radio', { name: /^Ouvrir maintenant/ }))
    expect((screen.getByRole('radio', { name: /^Ouvrir maintenant/ }) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByRole('status').textContent).toMatch(/non enregistrées/)
    expect(db.update).not.toHaveBeenCalled()

    await user.click(saveButton())
    expect(db.update).toHaveBeenCalledWith('matches', { availability_mode: 'all' })
    // Chaque ouverture enregistrée renvoie la notification (limite de 2 min vérifiée en base)
    expect(db.rpc).toHaveBeenCalledWith('reannounce_availability', { p_match_id: m.id })
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('indique qui reçoit la notification selon le mode', () => {
    render(<AvailabilitySettings match={m} />)
    expect(screen.getByRole('radio', { name: /^Automatique.*Tout le groupe reçoit une notification à ce moment-là/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^Sélection.*notification à eux seuls/ })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /^Ouvrir maintenant.*notification à tout le groupe/ })).toBeTruthy()
  })

  it('annule un changement de mode', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('radio', { name: /^Sélection/ }))
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect((screen.getByRole('radio', { name: /^Automatique/ }) as HTMLInputElement).checked).toBe(true)
    expect(saveButton().disabled).toBe(true)
    expect(db.update).not.toHaveBeenCalled()
  })

  it('enregistre la sélection de joueurs avec le mode', async () => {
    render(<AvailabilitySettings match={m} />)
    await user.click(screen.getByRole('radio', { name: /^Sélection/ }))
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
