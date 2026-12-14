import { describe, expect, it } from 'vitest'
import { effectiveOpening, previousMatchEnd, ruleOpening } from './opening'

const TZ = 'Europe/Paris'
const slot = (id: string, scheduled_at: string, cancelled_at: string | null = null) =>
  ({ id, scheduled_at, duration_min: 60, cancelled_at })
// Mercredi 23/12 à 19h30 (Paris), précédent : mercredi 16/12 à 19h30
const next = slot('b', '2026-12-23T18:30:00Z')
const prev = slot('a', '2026-12-16T18:30:00Z')

describe('ouverture automatique', () => {
  it('ouvre X jours avant, à l’heure locale', () => {
    expect(ruleOpening(next.scheduled_at, TZ, { daysBefore: 2, time: '08:00' })).toBe('2026-12-21T07:00:00.000Z')
    expect(ruleOpening(next.scheduled_at, TZ, { daysBefore: 0, time: '12:00' })).toBe('2026-12-23T11:00:00.000Z')
  })

  it('trouve la fin du match précédent, sans les matchs annulés', () => {
    expect(previousMatchEnd([prev, next], next)).toBe(new Date('2026-12-16T19:30:00Z').getTime())
    expect(previousMatchEnd([slot('a', prev.scheduled_at, '2026-12-01T00:00:00Z'), next], next)).toBeNull()
    expect(previousMatchEnd([prev, next], prev)).toBeNull()
  })

  it('jamais avant la fin du match précédent', () => {
    const ok = effectiveOpening([prev, next], next, TZ, { daysBefore: 2, time: '08:00' })
    expect(ok.tooEarly).toBe(false)
    expect(ok.at).toBe(ok.ruled)
    const early = effectiveOpening([prev, next], next, TZ, { daysBefore: 7, time: '08:00' })
    expect(early.tooEarly).toBe(true)
    expect(early.at).toBe(new Date('2026-12-16T19:30:00Z').getTime())
  })

  it('jamais après le coup d’envoi', () => {
    const late = effectiveOpening([next], next, TZ, { daysBefore: 0, time: '23:00' })
    expect(late.at).toBe(new Date(next.scheduled_at).getTime())
  })
})
