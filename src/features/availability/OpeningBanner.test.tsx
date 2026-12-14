// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { match, me, setApp } from '@/test/mockApp'
import { OpeningBanner } from './OpeningBanner'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

afterEach(cleanup)

describe('Bandeau d’ouverture des dispos', () => {
  it('le lien WhatsApp mène directement à l’onglet Dispos', () => {
    const open = match({ availability_mode: 'all' })
    const app = setApp({ me: me({ is_admin: true }) })
    Object.assign(app.week, { match: open, earlyIds: () => [] })
    render(<OpeningBanner match={open} />)
    const link = screen.getByRole('link', { name: 'Prévenir le groupe sur WhatsApp' })
    const text = new URL(link.getAttribute('href')!).searchParams.get('text')!
    expect(text).toContain(`${window.location.origin}/dispos`)
  })
})

describe('Message WhatsApp avec places restantes', () => {
  it('ajoute les places restantes quand des membres ont répondu', () => {
    const open = match({ availability_mode: 'all' })
    const app = setApp({ me: me({ is_admin: true }) })
    Object.assign(app.week, { match: open, earlyIds: () => [] })
    render(<OpeningBanner match={open} progress={{ available: 4, responded: 6 }} />)
    const link = screen.getByRole('link', { name: 'Prévenir le groupe sur WhatsApp' })
    const text = new URL(link.getAttribute('href')!).searchParams.get('text')!
    expect(text).toContain('Il reste 6 places')
  })
})
