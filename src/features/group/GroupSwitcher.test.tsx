// @vitest-environment jsdom
import '@/test/dialog'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setApp } from '@/test/mockApp'
import { GroupSwitcher } from './GroupSwitcher'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('@/lib/supabase', () => ({
  supabase: { rpc: vi.fn(async () => ({ data: [], error: null })) },
  unwrap: async (p: Promise<{ data: unknown }>) => (await p).data,
}))
vi.mock('@/components/ui/Toast', () => ({
  useAction: () => ({ busy: false, run: async (action: () => Promise<unknown>) => { await action(); return true } }),
  useToast: () => () => {},
}))

beforeEach(() => setApp())
afterEach(cleanup)

describe('GroupSwitcher', () => {
  it('liste les groupes sans lien d’invitation', () => {
    render(<GroupSwitcher onClose={() => {}} />)
    expect(screen.getByText('Mes groupes')).toBeTruthy()
  })

  it('ouvre « Rejoindre un groupe » pré-rempli quand un lien d’invitation a été suivi', () => {
    render(<GroupSwitcher onClose={() => {}} inviteCode="afc4b7a1b2c3" />)
    expect(screen.getByText('Rejoindre un groupe')).toBeTruthy()
    expect(screen.getByDisplayValue('afc4b7a1b2c3')).toBeTruthy()
  })
})
