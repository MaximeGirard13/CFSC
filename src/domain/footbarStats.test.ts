import { describe, expect, it } from 'vitest'
import type { FootbarSession } from '@/services/footbar'
import { formatMetric, intensity, series, summarize } from './footbarStats'

function session(id: number, date: string, over: Partial<FootbarSession> = {}): FootbarSession {
  return {
    id, start_date: date, stop_date: date, title: null, match_type: 'match',
    duration: 3600, playing_time: 3000, distance: 5000, sprint_speed: 7, sprint_count: 10, hsr_plus: 300,
    acceleration_count: 20, deceleration_count: 18, footbar_load: 200, rpe: 6,
    pass_count: 30, shot_count: 4, shot_speed: 20, goals_scored: 1, assists_delivered: 0, ...over,
  }
}

const history = [
  session(3, '2026-12-09T18:30:00Z', { distance: 6000 }),
  session(1, '2026-11-25T18:30:00Z', { distance: 4000 }),
  session(2, '2026-12-02T18:30:00Z', { distance: null }),
]

describe('stats Footbar', () => {
  it('convertit les unités et trie la série par date, sans les valeurs absentes', () => {
    expect(series(history, 'distance')).toEqual([
      { id: 1, date: '2026-11-25T18:30:00Z', value: 4 },
      { id: 3, date: '2026-12-09T18:30:00Z', value: 6 },
    ])
    expect(series(history, 'sprint_speed')[0]?.value).toBeCloseTo(25.2)
  })

  it('calcule l’intensité en mètres par minute de jeu', () => {
    expect(intensity(session(1, '', { distance: 5000, playing_time: 3000 }))).toBe(100)
    expect(intensity(session(1, '', { distance: 5000, playing_time: null, duration: 1500 }))).toBe(200)
    expect(intensity(session(1, '', { distance: null }))).toBeNull()
  })

  it('compare la séance du match à la moyenne des autres et détecte le record', () => {
    const current = history[0]!
    const summary = summarize(history, 'distance', current)
    expect(summary.average).toBe(4)
    expect(summary.delta).toBe(50)
    expect(summary.isRecord).toBe(true)
    expect(summary.best?.id).toBe(3)
  })

  it('ne parle ni de moyenne ni de record avec une seule séance', () => {
    const only = session(9, '2026-12-09T18:30:00Z')
    expect(summarize([only], 'distance', only)).toMatchObject({ average: null, delta: null, isRecord: false })
  })

  it('formate à la française', () => {
    expect(formatMetric('distance', 5.4321)).toBe('5,43')
    expect(formatMetric('sprint_count', 12.4)).toBe('12')
  })
})
