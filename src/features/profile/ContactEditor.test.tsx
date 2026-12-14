// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Copyright } from '@/components/layout/Copyright'
import { contactMailto, CONTACT_SUBJECT, isContactEmail } from '@/domain/contact'
import { refreshEditorContact, resetEditorContact } from '@/hooks/useEditorContact'
import { LegalPage } from '@/features/auth/LegalPage'
import { me, setApp } from '@/test/mockApp'
import { ContactEditorCard } from './ProfileScreen'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }))

beforeEach(() => {
  rpc.mockReset()
  setApp()
})
afterEach(cleanup)

const inRouter = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('Contact de l’éditeur : règles', () => {
  it('valide l’adresse comme la base', () => {
    expect(isContactEmail('contact@five.fr')).toBe(true)
    expect(isContactEmail('pas un email')).toBe(false)
    expect(isContactEmail('a@b')).toBe(false)
    expect(isContactEmail(`${'a'.repeat(250)}@b.fr`)).toBe(false)
  })
  it('préremplit l’objet du mail', () => {
    expect(contactMailto('contact@five.fr')).toBe(`mailto:contact@five.fr?subject=${encodeURIComponent(CONTACT_SUBJECT)}`)
  })
})

describe('Contact de l’éditeur : affichage', () => {
  it('charge l’adresse publique une seule fois et l’affiche partout', async () => {
    resetEditorContact()
    rpc.mockResolvedValue({ data: 'contact@five.fr', error: null })
    inRouter(<><Copyright /><ContactEditorCard /></>)
    expect(await screen.findByText('contact@five.fr')).toBeTruthy()
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith('editor_contact_email')
    const link = screen.getByRole('link', { name: 'Contacter l’éditeur' }) as HTMLAnchorElement
    expect(link.href).toContain('mailto:contact@five.fr?subject=')
  })

  it('mentions légales : adresse publique et droits RGPD', () => {
    resetEditorContact('contact@five.fr')
    inRouter(<LegalPage />)
    expect(screen.getByText('Contact')).toBeTruthy()
    expect(screen.getByRole('link', { name: /contact@five\.fr/ })).toBeTruthy()
    expect(screen.getByText(/Adresse publique/)).toBeTruthy()
    expect(screen.queryByText(/par l’administrateur du groupe/)).toBeNull()
  })

  it('sans adresse : pas de lien, message clair pour un membre', () => {
    resetEditorContact(null)
    inRouter(<><Copyright /><ContactEditorCard /></>)
    expect(screen.queryByRole('link', { name: 'Contacter l’éditeur' })).toBeNull()
    expect(screen.getByText(/pas encore renseignée/).textContent).toContain('administrateur du groupe')
  })

  it('sans adresse : indique à l’admin où la renseigner', () => {
    setApp({ me: me({ is_admin: true }) })
    resetEditorContact(null)
    inRouter(<ContactEditorCard />)
    expect(screen.getByText(/pas encore renseignée/).textContent).toContain('Admin > Réglages du groupe')
  })

  it('se met à jour après un changement dans les réglages', async () => {
    resetEditorContact(null)
    inRouter(<ContactEditorCard />)
    rpc.mockResolvedValue({ data: 'nouveau@five.fr', error: null })
    await act(() => refreshEditorContact())
    expect(screen.getByText('nouveau@five.fr')).toBeTruthy()
  })
})
