import { describe, expect, it } from 'vitest'
import { removePlayer, replacements, startersBefore } from './selection'

const ten = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']

describe('replacements (061)', () => {
  it('mêmes 10, ordre changé : rien à remplacer', () => {
    expect(replacements(ten, [...ten].reverse())).toEqual([])
  })

  it('le remplaçant qui monte prend la place du sortant', () => {
    const draft = removePlayer({ starters: ten, substitutes: ['x', 'y'] }, 'c')
    expect(replacements(ten, draft.starters)).toEqual([{ out: 'c', in: 'x' }])
  })

  it('plusieurs remplacements appariés dans l’ordre de la liste', () => {
    const after = ten.map((k) => (k === 'b' ? 'y' : k === 'h' ? 'x' : k))
    expect(replacements(ten, after)).toEqual([{ out: 'b', in: 'y' }, { out: 'h', in: 'x' }])
  })

  it('5 changements ou une liste incomplète : autre équipe', () => {
    expect(replacements(ten, [...ten.slice(0, 5), 'v', 'w', 'x', 'y', 'z'])).toBeNull()
    expect(replacements(ten, ten.slice(0, 9))).toBeNull()
    expect(replacements(ten.slice(0, 9), [...ten.slice(0, 9), 'x'])).toBeNull()
  })
})

describe('startersBefore (063)', () => {
  it('ajoute le joueur retiré sans remplaçant, encore présent dans les compos', () => {
    const nine = ten.slice(0, 9)
    expect(replacements(startersBefore(nine, ten), [...nine, 'x'])).toEqual([{ out: 'j', in: 'x' }])
    expect(startersBefore(nine, undefined)).toEqual(nine)
  })
})
