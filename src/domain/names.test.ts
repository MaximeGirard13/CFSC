import { describe, expect, it } from 'vitest'
import { matchesSearch, parseNames } from './names'

describe('import rapide', () => {
  it('nettoie, dédoublonne et ignore les numéros', () => {
    const text = '1. Chris\n- Alex, flo\n~ Seb\n+33 6 12 34 56 78\nchris\nMaxime 2'
    expect(parseNames(text, ['Flo'])).toEqual({
      fresh: ['Chris', 'Alex', 'Seb', 'Maxime 2'],
      existing: ['flo'],
    })
  })
})

describe('recherche de membres', () => {
  const eloise = { first_name: 'Éloïse', last_name: 'Martin', nickname: 'La Fusée' }
  it('ignore la casse et les accents', () => {
    expect(matchesSearch(eloise, 'eloise')).toBe(true)
    expect(matchesSearch(eloise, 'ÉLO')).toBe(true)
    expect(matchesSearch(eloise, 'fusee')).toBe(true)
  })
  it('cherche aussi le nom, mot par mot', () => {
    expect(matchesSearch(eloise, 'mart elo')).toBe(true)
    expect(matchesSearch(eloise, 'martin paul')).toBe(false)
  })
  it('une recherche vide garde tout le monde', () => {
    expect(matchesSearch({ first_name: 'Seb', last_name: null, nickname: null }, '   ')).toBe(true)
    expect(matchesSearch({ first_name: 'Seb', last_name: null, nickname: null }, 'alex')).toBe(false)
  })
})

describe('ordre alphabétique', () => {
  it('ignore accents et casse, et prend le surnom en priorité', async () => {
    const { compareByName } = await import('./names')
    const list = [
      { first_name: 'Zoé' }, { first_name: 'émile' }, { first_name: 'Eric', nickname: 'Rico' }, { first_name: 'Alex' },
    ]
    expect([...list].sort(compareByName).map((p) => p.nickname || p.first_name)).toEqual(['Alex', 'émile', 'Rico', 'Zoé'])
  })
})
