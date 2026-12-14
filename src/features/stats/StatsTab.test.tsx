// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import type { FootbarSession } from '@/services/footbar'
import { setApp } from '@/test/mockApp'
import StatsTab from './StatsTab'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const hooks = vi.hoisted(() => ({ footbar: {} as object }))
vi.mock('@/hooks/useFootbar', () => ({ useFootbar: () => hooks.footbar }))

function session(id: number, date: string, distance: number, sprint_speed = 7): FootbarSession {
  return {
    id, start_date: date, stop_date: date, title: null, match_type: 'match',
    duration: 3600, playing_time: 3000, distance, sprint_speed, sprint_count: 10, hsr_plus: 300,
    acceleration_count: 20, deceleration_count: 18, footbar_load: 200, rpe: 7,
    pass_count: 30, shot_count: 4, shot_speed: 20, goals_scored: 2, assists_delivered: 1,
  }
}

const older = session(1, '2026-11-25T18:30:00Z', 4000, 8)
const current = session(2, '2026-12-09T18:30:00Z', 6000)

const mockFootbar = (session: FootbarSession | null, history: FootbarSession[]) => {
  hooks.footbar = {
    connected: true, session, history, searched: false, outcome: {},
    sync: vi.fn(async () => {}), reload: vi.fn(async () => {}),
  }
}

const card = (title: string) => screen.getByRole('heading', { name: title }).closest('section')!
const renderTab = () => render(<MemoryRouter><ToastProvider><StatsTab /></ToastProvider></MemoryRouter>)
const user = userEvent.setup()

beforeEach(() => setApp())
afterEach(() => cleanup())

describe('Stats Footbar', () => {
  it('met en avant la distance du match, son écart à la moyenne et le record', () => {
    mockFootbar(current, [older, current])
    renderTab()
    const match = card('Ma séance du match')
    expect(within(match).getByText('Distance parcourue')).toBeTruthy()
    expect(within(match).getByText(/\+50 % vs ta moyenne/)).toBeTruthy()
    expect(within(match).getAllByText('Record').length).toBeGreaterThan(0)
    expect(within(match).getByText('Ton match face à tes records')).toBeTruthy()
    expect(within(match).getByRole('meter', { name: 'Effort ressenti' })).toBeTruthy()
  })

  it('affiche la progression et les records, et change d’indicateur', async () => {
    mockFootbar(current, [older, current])
    renderTab()
    const progress = card('Ma progression')
    expect(within(progress).getByText(/2 séances · 10 km parcourus au total/)).toBeTruthy()
    await user.click(within(progress).getByRole('tab', { name: 'Vitesse max' }))
    expect(within(progress).getByRole('tab', { name: 'Vitesse max' }).getAttribute('aria-selected')).toBe('true')
    // Dernier match sélectionné par défaut : 7 m/s = 25,2 km/h
    expect(within(progress).getAllByText('25,2').length).toBeGreaterThan(0)
    const records = card('Mes records')
    expect(within(records).getByText('28,8')).toBeTruthy()
  })

  it('avec une seule séance, pas de comparaison ni de courbe', () => {
    mockFootbar(current, [current])
    renderTab()
    expect(screen.queryByText(/vs ta moyenne/)).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Ma progression' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Mes records' })).toBeTruthy()
  })
})
