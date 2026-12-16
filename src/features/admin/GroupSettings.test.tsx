// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canEditEditorContact } from '@/domain/contact'
import { me, setApp } from '@/test/mockApp'
import type { GroupRow } from '@/types/database.types'
import { GroupSettings } from './GroupSettings'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('./GroupLogo', () => ({ GroupLogo: () => null }))
vi.mock('@/hooks/useEditorContact', () => ({
  refreshEditorContact: async () => {},
  useEditorContact: () => 'five.cfsc@gmail.com',
  useIsAppEditor: (fallback: boolean) => editor.value ?? fallback,
}))
const editor = vi.hoisted(() => ({ value: undefined as boolean | undefined }))

const db = vi.hoisted(() => ({ update: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (name: string, args: unknown) => {
      db.rpc(name, args)
      return { data: null, error: null }
    },
    from: (table: string) => ({
      update: (patch: unknown) => {
        db.update(table, patch)
        return { eq: async () => ({ data: null, error: null }) }
      },
    }),
  },
  unwrap: async (query: Promise<{ data: unknown }>) => (await query).data,
  errorMessage: (e: unknown) => String(e),
}))

const group = {
  id: 'g1', name: 'CSC', venue_name: 'Five Club', venue_address: '1 rue du Stade', venue_lat: 43.3, venue_lon: 5.4,
  match_weekday: 3, default_kickoff: '19:30:00', match_duration_min: 60, max_matches_per_week: 1,
  open_days_before: 2, default_open_time: '12:00:00', mvp_vote_enabled: true, video_share_url: null,
  timezone: 'Europe/Paris',
} as unknown as GroupRow

const user = userEvent.setup()
beforeEach(() => {
  editor.value = undefined
  db.update.mockClear()
  db.rpc.mockClear()
})
afterEach(cleanup)

describe('Contact de l’éditeur universel, réservé à l’admin principal (053, 054)', () => {
  it('règle : seul l’admin principal', () => {
    expect(canEditEditorContact({ is_admin: true, is_protected_default: true })).toBe(true)
    expect(canEditEditorContact({ is_admin: true, is_protected_default: false })).toBe(false)
    expect(canEditEditorContact({ is_admin: false, is_protected_default: true })).toBe(false)
  })

  it('admin principal : adresse universelle affichée, modifiable, envoyée au réglage global', async () => {
    setApp({ me: me({ is_admin: true, is_protected_default: true }), group })
    render(<GroupSettings />)
    const input = screen.getByPlaceholderText('contact@exemple.fr') as HTMLInputElement
    expect(input.value).toBe('five.cfsc@gmail.com')
    expect(screen.getByText(/la changer la change pour tous les groupes/)).toBeTruthy()
    await user.clear(input)
    await user.type(input, ' Editeur@five.example ')
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }))
    expect(db.update.mock.calls[0]?.[1]).not.toHaveProperty('contact_email')
    expect(db.rpc).toHaveBeenCalledWith('set_editor_contact_email', { p_email: 'editeur@five.example' })
  })

  it('admin principal : adresse inchangée, rien envoyé ; adresse vide refusée', async () => {
    setApp({ me: me({ is_admin: true, is_protected_default: true }), group })
    render(<GroupSettings />)
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }))
    expect(db.update).toHaveBeenCalledTimes(1)
    expect(db.rpc).not.toHaveBeenCalled()
    await user.clear(screen.getByPlaceholderText('contact@exemple.fr'))
    expect(screen.getByText(/Aucune adresse renseignée/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }))
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('autre admin : lecture seule, mention, contact jamais envoyé', async () => {
    setApp({ me: me({ is_admin: true, is_protected_default: false }), group })
    render(<GroupSettings />)
    expect(screen.queryByPlaceholderText('contact@exemple.fr')).toBeNull()
    const field = screen.getByLabelText('Email de contact (lecture seule)') as HTMLInputElement
    expect(field.value).toBe('five.cfsc@gmail.com')
    expect(field.disabled).toBe(true)
    expect(screen.getByText(/Seul l’éditeur peut modifier cette adresse/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }))
    expect(db.update).toHaveBeenCalledTimes(1)
    expect(db.update.mock.calls[0]?.[1]).not.toHaveProperty('contact_email')
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('éditeur dans un autre groupe où il est admin ordinaire : toujours modifiable (054)', () => {
    editor.value = true
    setApp({ me: me({ is_admin: true, is_protected_default: false }), group })
    render(<GroupSettings />)
    expect((screen.getByPlaceholderText('contact@exemple.fr') as HTMLInputElement).value).toBe('five.cfsc@gmail.com')
  })

  it('admin principal d’un groupe mais pas l’éditeur selon le serveur : lecture seule', () => {
    editor.value = false
    setApp({ me: me({ is_admin: true, is_protected_default: true }), group })
    render(<GroupSettings />)
    expect(screen.queryByPlaceholderText('contact@exemple.fr')).toBeNull()
  })
})
