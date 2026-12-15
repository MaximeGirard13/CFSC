// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setApp } from '@/test/mockApp'
import { INVITE_DISMISSED, PushInvite } from './PushInvite'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const push = vi.hoisted(() => ({
  supported: true, subscribed: false, enabledHere: false, iphone: false,
  enablePush: vi.fn(async () => {}),
}))
vi.mock('@/services/push', () => ({
  pushSupported: () => push.supported,
  currentSubscription: async () => (push.subscribed ? {} : null),
  pushEnabledHere: () => push.enabledHere,
  isIphone: () => push.iphone,
  isInstalled: () => false,
  enablePush: push.enablePush,
}))
vi.mock('@/components/ui/Toast', () => ({ useAction: () => ({
  busy: false,
  run: async (action: () => Promise<unknown>) => { try { await action(); return true } catch { return false } },
}) }))

let permission: NotificationPermission = 'default'
beforeEach(() => {
  Object.assign(push, { supported: true, subscribed: false, enabledHere: false, iphone: false })
  push.enablePush.mockClear()
  permission = 'default'
  vi.stubGlobal('Notification', { get permission() { return permission } })
  localStorage.clear()
  setApp()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Invitation à activer les notifications', () => {
  it('s’affiche tant que ce téléphone n’est pas abonné, et active au clic', async () => {
    render(<PushInvite />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Activer les notifications' }))
    expect(push.enablePush).toHaveBeenCalledOnce()
    expect(screen.queryByRole('region', { name: 'Activer les notifications' })).toBeNull()
  })

  it('ne s’affiche pas si les notifications sont déjà actives ici', async () => {
    Object.assign(push, { subscribed: true, enabledHere: true })
    render(<PushInvite />)
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText(/Ne rate plus/)).toBeNull()
  })

  it('ne s’affiche pas si le navigateur les a refusées', async () => {
    permission = 'denied'
    render(<PushInvite />)
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText(/Ne rate plus/)).toBeNull()
  })

  it('« Plus tard » la ferme et elle ne revient pas', async () => {
    render(<PushInvite />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Plus tard' }))
    expect(screen.queryByText(/Ne rate plus/)).toBeNull()
    expect(localStorage.getItem(INVITE_DISMISSED)).toBe('1')
    cleanup()
    render(<PushInvite />)
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByText(/Ne rate plus/)).toBeNull()
  })

  it('sur iPhone hors écran d’accueil, explique comment installer l’appli', async () => {
    Object.assign(push, { supported: false, iphone: true })
    render(<PushInvite />)
    expect(await screen.findByText(/Sur l’écran d’accueil/)).toBeTruthy()
    expect(push.enablePush).not.toHaveBeenCalled()
  })
})
