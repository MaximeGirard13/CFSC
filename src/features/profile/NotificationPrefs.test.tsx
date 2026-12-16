// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setApp } from '@/test/mockApp'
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
    expect(screen.getAllByRole('switch')).toHaveLength(4)
  })

  it('coupe la notification sur l’appareil pour un seul type', async () => {
    render(<NotificationPrefs />)
    await userEvent.setup().click(screen.getAllByRole('switch')[0]!)
    const prefs = (update.mock.calls[0] as unknown as [{ notification_prefs: Record<string, { push: boolean }> }])[0]
      .notification_prefs
    expect(Object.values(prefs).filter((p) => !p.push)).toHaveLength(1)
  })
})
