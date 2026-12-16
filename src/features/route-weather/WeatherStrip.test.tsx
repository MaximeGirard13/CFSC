// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { match, setApp } from '@/test/mockApp'
import { matchForecast, type WeatherSlot } from '@/services/weatherApi'
import { WEATHER_NO_MORE, WEATHER_NOT_YET, WeatherStrip } from './WeatherStrip'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('@/services/weatherApi', () => ({ matchForecast: vi.fn() }))

const forecast = vi.mocked(matchForecast)
const slot = (time: string): WeatherSlot =>
  ({ time, temperature: 8, apparent: 6, rain: 10, wind: 12, code: 1, isDay: false })

// Match à 19h30 (Paris) d'une heure : la météo part de 20h30
const futureMatch = match({ scheduled_at: '2026-12-23T18:30:00Z', duration_min: 60 })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T11:00:00Z'))
  setApp()
  forecast.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('WeatherStrip', () => {
  it('demande la météo à partir de la fin du match et affiche 8 créneaux', async () => {
    const times = Array.from({ length: 8 }, (_, i) => new Date(Date.parse('2026-12-23T19:30:00Z') + i * 1800_000).toISOString())
    forecast.mockResolvedValue(times.map(slot))
    render(<WeatherStrip match={futureMatch} />)
    expect(await screen.findByText('20:30')).toBeTruthy()
    expect(forecast.mock.calls[0]![2]).toBe('2026-12-23T19:30:00.000Z')
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
  })

  it('affiche « pas encore disponible » quand la date est trop lointaine', async () => {
    forecast.mockRejectedValue(new Error('400'))
    render(<WeatherStrip match={futureMatch} />)
    expect(await screen.findByText(WEATHER_NOT_YET)).toBeTruthy()
  })

  it('affiche « pas encore disponible » quand les prévisions sont incomplètes', async () => {
    forecast.mockResolvedValue([slot('2026-12-23T19:30:00Z')])
    render(<WeatherStrip match={futureMatch} />)
    expect(await screen.findByText(WEATHER_NOT_YET)).toBeTruthy()
  })

  it('affiche « plus disponible » pour un vieux match', async () => {
    forecast.mockRejectedValue(new Error('400'))
    render(<WeatherStrip match={match({ scheduled_at: '2026-01-07T18:30:00Z', duration_min: 60 })} />)
    expect(await screen.findByText(WEATHER_NO_MORE)).toBeTruthy()
  })
})
