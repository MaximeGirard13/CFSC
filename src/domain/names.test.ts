import { describe, expect, it } from 'vitest'
import { parseNames } from './names'

describe('import rapide', () => {
  it('nettoie, dédoublonne et ignore les numéros', () => {
    const text = '1. Chris\n- Alex, flo\n~ Seb\n+33 6 12 34 56 78\nchris\nMaxime 2'
    expect(parseNames(text, ['Flo'])).toEqual({
      fresh: ['Chris', 'Alex', 'Seb', 'Maxime 2'],
      existing: ['flo'],
    })
  })
})
