// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canAutoReload, isStaleAssetError, RELOAD_COOLDOWN_MS } from '@/lib/appRecovery'
import { ErrorBoundary } from './ErrorBoundary'

const reload = vi.fn()

beforeEach(() => {
  sessionStorage.clear()
  reload.mockReset()
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, reload } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function Boom({ error }: { error: Error }): never {
  throw error
}

describe('isStaleAssetError', () => {
  it('reconnaît un fichier d’une ancienne version introuvable', () => {
    expect(isStaleAssetError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/LineupTab-abc.js'))).toBe(true)
    expect(isStaleAssetError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleAssetError(new Error('Unable to preload CSS for /assets/RouteMap.css'))).toBe(true)
    expect(isStaleAssetError(new RangeError('Invalid time value'))).toBe(false)
  })
})

describe('canAutoReload', () => {
  it('ne recharge pas deux fois de suite (pas de boucle)', () => {
    const now = 1_000_000
    expect(canAutoReload({ getItem: () => null }, now)).toBe(true)
    expect(canAutoReload({ getItem: () => String(now - 1000) }, now)).toBe(false)
    expect(canAutoReload({ getItem: () => String(now - RELOAD_COOLDOWN_MS - 1) }, now)).toBe(true)
  })
})

describe('ErrorBoundary', () => {
  it('affiche un message et un bouton au lieu d’une page noire', async () => {
    render(<ErrorBoundary><Boom error={new RangeError('Invalid time value')} /></ErrorBoundary>)
    expect(screen.getByRole('alert').textContent).toContain('souci d’affichage')
    expect(screen.getByRole('alert').textContent).toContain('Détail :')
    expect(reload).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Recharger l’appli' }))
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
  })

  it('recharge tout seul, une fois, quand un fichier d’une ancienne version manque', async () => {
    const stale = new TypeError('Failed to fetch dynamically imported module: /assets/HistoryTab-old.js')
    render(<ErrorBoundary><Boom error={stale} /></ErrorBoundary>)
    expect(screen.getByRole('alert').textContent).toContain('Mise à jour')
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    cleanup()

    // Deuxième échec juste après : on ne boucle pas, on laisse le bouton
    render(<ErrorBoundary><Boom error={stale} /></ErrorBoundary>)
    expect(screen.getByRole('button', { name: 'Recharger l’appli' })).toBeTruthy()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
