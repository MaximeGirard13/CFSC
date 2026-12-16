import { describe, expect, it } from 'vitest'
import { avatarHue, avatarIdentity, initialsOf } from './initials'

describe('initiales de la pastille', () => {
  it('prénom + nom, en majuscules', () => {
    expect(initialsOf('maxime', 'girard')).toBe('MG')
    expect(initialsOf('élodie', 'Durand')).toBe('ÉD')
  })
  it('nom composé : seulement la première initiale du nom', () => {
    expect(initialsOf('Matthieu', 'Hymonnet Dupont')).toBe('MH')
  })
  it('sans nom : prénom composé = 2 lettres, sinon 1', () => {
    expect(initialsOf('Jean-Pierre', null)).toBe('JP')
    expect(initialsOf('Alex', null)).toBe('A')
    expect(initialsOf('  Alex  ', '  ')).toBe('A')
  })
  it('joueur anonymisé ou nom vide : pas d’initiales (pastille neutre)', () => {
    expect(initialsOf('Joueur anonymisé', null)).toBeNull()
    expect(initialsOf('', null)).toBeNull()
    expect(initialsOf('---', null)).toBeNull()
  })
  it('couleur stable et dans la palette', () => {
    expect(avatarHue('abc')).toBe(avatarHue('abc'))
    expect(avatarHue('abc') % 30).toBe(0)
    expect(avatarHue('abc')).toBeLessThan(360)
  })
  it('invité : initiales du nom saisi, jamais de photo ni couronne', () => {
    expect(avatarIdentity('guest:Paul Martin', undefined, 'x.jpg')).toEqual(
      { initials: 'PM', seed: 'guest:Paul Martin', president: false })
  })
  it('ancien joueur introuvable : neutre', () => {
    expect(avatarIdentity('id-1', undefined, undefined).initials).toBeNull()
  })
})
