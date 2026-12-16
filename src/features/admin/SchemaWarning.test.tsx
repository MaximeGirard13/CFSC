// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => rpc(...args) } }))
const { SchemaWarning } = await import('./SchemaWarning')
const { EXPECTED_SCHEMA_VERSION, migrationLabel } = await import('@/lib/schemaVersion')

afterEach(() => {
  cleanup()
  rpc.mockReset()
})

describe('SchemaWarning', () => {
  it('ne dit rien quand la base est à jour', async () => {
    rpc.mockResolvedValue({ data: EXPECTED_SCHEMA_VERSION, error: null })
    render(<SchemaWarning />)
    await Promise.resolve()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('liste les migrations à lancer quand la base est en retard', async () => {
    rpc.mockResolvedValue({ data: EXPECTED_SCHEMA_VERSION - 2, error: null })
    render(<SchemaWarning />)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain(`${migrationLabel(EXPECTED_SCHEMA_VERSION - 1)}, ${migrationLabel(EXPECTED_SCHEMA_VERSION)}`)
  })

  it('base d’avant le registre (064 pas lancée) : prévient aussi', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } })
    render(<SchemaWarning />)
    expect((await screen.findByRole('alert')).textContent).toContain('064')
  })

  it('erreur réseau : ne dit rien', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '', message: 'Failed to fetch' } })
    render(<SchemaWarning />)
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
