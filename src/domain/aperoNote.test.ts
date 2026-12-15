import { describe, expect, it } from 'vitest'
import type { WeatherSlot } from '@/services/weatherApi'
import { aperoNote } from './aperoNote'

const slot = (over: Partial<WeatherSlot> = {}): WeatherSlot => ({
  time: '2026-12-16T19:30:00Z', temperature: 9, apparent: 8, rain: 0, wind: 5, code: 3, isDay: false, ...over,
})

describe('aperoNote', () => {
  it('rien sans prévisions', () => expect(aperoNote([])).toBeUndefined())
  it('beau et doux : dehors', () => expect(aperoNote([slot({ apparent: 20, code: 0 })])).toMatch(/lever le coude en extérieur/))
  it('frais et sec', () => expect(aperoNote([slot(), slot({ apparent: 7 })])).toMatch(/doudoune/))
  it('pluie : au sec', () => expect(aperoNote([slot(), slot({ rain: 70, code: 61 })])).toMatch(/au sec/))
  it('averse possible', () => expect(aperoNote([slot({ rain: 30 })])).toMatch(/parasol/))
  it('froid : vin chaud', () => expect(aperoNote([slot({ apparent: 1 })])).toMatch(/vin chaud/))
  it('neige', () => expect(aperoNote([slot({ code: 73, apparent: -2 })])).toMatch(/Il neige/))
  it('orage prioritaire', () => expect(aperoNote([slot({ code: 95, rain: 90 })])).toMatch(/Orage/))
  it('vent fort', () => expect(aperoNote([slot({ wind: 40 })])).toMatch(/souffle/))
})
