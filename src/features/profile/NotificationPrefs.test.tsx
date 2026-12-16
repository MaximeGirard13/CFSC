// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { me, setApp } from '@/test/mockApp'
import { NotificationPrefs } from './NotificationPrefs'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('./PushToggle', () => ({ PushToggle: () => null }))

const update = vi.hoisted(() => vi.fn(async () => true))
vi.mock('./useUpdateMe', () => ({ useUpdateMe: () => ({ busy: false, update }) }))

beforeEach(() => {
  update.mockClear()
  setApp()
})
afterEach(cleanup)

describe('Préférences de notification', () => {
  it('ne propose plus de notification par email', () => {
    render(<NotificationPrefs />)
    expect(screen.queryByText(/email/i)).toBeNull()
    expect(screen.queryByText('Notification sur l’appareil')).toBeNull()
    // Match, 10 publiés, compo définitive, dispos, revote, fiche modifiée
    expect(screen.getAllByRole('switch')).toHaveLength(6)
    expect(screen.getByRole('switch', { name: 'Un admin a modifié ma fiche' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Les 10 ont changé : vote à nouveau pour la compo' })).toBeTruthy()
  })

  it('« Nouveau membre » et « Départ » : réglages montrés aux admins seulement, activés par défaut', () => {
    render(<NotificationPrefs />)
    expect(screen.queryByText('Nouveau membre dans le groupe')).toBeNull()
    expect(screen.queryByText('Départ d’un membre')).toBeNull()
    cleanup()
    setApp({ me: { ...me(), is_admin: true } })
    render(<NotificationPrefs />)
    expect(screen.getAllByRole('switch')).toHaveLength(9)
    expect(screen.getByRole('switch', { name: 'Départ d’un membre' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Nouveau membre dans le groupe' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('switch', { name: 'Match terminé : rappel pour l’archiver' }).getAttribute('aria-checked')).toBe('true')
  })

  it('coupe la notification sur l’appareil pour un seul type', async () => {
    render(<NotificationPrefs />)
    await userEvent.setup().click(screen.getAllByRole('switch')[0]!)
    const prefs = (update.mock.calls[0] as unknown as [{ notification_prefs: Record<string, { push: boolean }> }])[0]
      .notification_prefs
    expect(Object.values(prefs).filter((p) => !p.push)).toHaveLength(1)
  })

  it('explique, replié par défaut, que les notifications se règlent groupe par groupe', async () => {
    render(<NotificationPrefs />)
    expect(screen.queryByText(/groupe par groupe :/)).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: /Réglées groupe par groupe/ }))
    expect(screen.getByText(/groupe par groupe :/)).toBeTruthy()
    expect(screen.getByText(/suppression du groupe .* est toujours envoyée/)).toBeTruthy()
  })
})
