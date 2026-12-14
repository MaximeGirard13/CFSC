// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ rpc: vi.fn(async () => ({ data: null, error: null })) }))
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: mocks.rpc },
  unwrap: async (p: Promise<{ data: unknown; error: unknown }>) => (await p).data,
}))
vi.mock('@/lib/env', () => ({ env: { vapidPublicKey: 'AAAA' } }))

import { claimPushSubscription } from './push'

const subscription = { toJSON: () => ({ endpoint: 'https://push/1', keys: { p256dh: 'k', auth: 'a' } }) }

function setup({ granted = true, flag = true, subscribed = true } = {}) {
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  Object.defineProperty(window, 'PushManager', { value: function PushManager() {}, configurable: true })
  Object.defineProperty(window, 'Notification', { value: { permission: granted ? 'granted' : 'default' }, configurable: true })
  Object.defineProperty(navigator, 'serviceWorker', {
    value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => (subscribed ? subscription : null) } }) },
    configurable: true,
  })
  if (flag) localStorage.setItem('fdm.push', '1')
  else localStorage.removeItem('fdm.push')
}

beforeEach(() => vi.clearAllMocks())

describe('claimPushSubscription', () => {
  it('rattache l’abonnement de ce téléphone à la fiche connectée', async () => {
    setup()
    await claimPushSubscription('p2')
    expect(mocks.rpc).toHaveBeenCalledWith('save_push_subscription', expect.objectContaining({
      p_player_id: 'p2', p_endpoint: 'https://push/1', p_p256dh: 'k', p_auth: 'a',
    }))
  })
  it('ne fait rien si le push n’a pas été activé sur ce téléphone', async () => {
    setup({ flag: false })
    await claimPushSubscription('p2')
    setup({ granted: false })
    await claimPushSubscription('p2')
    setup({ subscribed: false })
    await claimPushSubscription('p2')
    expect(mocks.rpc).not.toHaveBeenCalled()
  })
})
