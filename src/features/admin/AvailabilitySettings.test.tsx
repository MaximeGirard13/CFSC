// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, me, setApp } from '@/test/mockApp'
import { AvailabilitySettings } from './AvailabilitySettings'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const db = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: (patch: unknown) => {
        db.update(patch)
        return { eq: async (...args: unknown[]) => (db.eq(...args), { data: null, error: null }) }
      },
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
  db.update.mockClear()
  refresh.mockClear()
  setApp({
    me: me({ is_admin: true }),
    week: { match: m, now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => [], refresh } as never,
  })
})
afterEach(cleanup)

describe('Admin : ouverture des disponibilités', () => {
  it('n’enregistre la date qu’au clic sur le bouton', async () => {
    render(<AvailabilitySettings match={m} />)
    const input = screen.getByLabelText(/Date d’ouverture/) as HTMLInputElement
    const save = screen.getByRole('button', { name: 'Enregistrer l’ouverture' }) as HTMLButtonElement
    expect(input.value).toBe('2026-12-14T12:00')
    expect(save.disabled).toBe(true)

    fireEvent.change(input, { target: { value: '2026-12-15T09:30' } })
    fireEvent.blur(input)
    expect(db.update).not.toHaveBeenCalled()
    expect(save.disabled).toBe(false)

    await user.click(save)
    expect(db.update).toHaveBeenCalledWith({ availability_opens_at: '2026-12-15T08:30:00.000Z' })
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
})
