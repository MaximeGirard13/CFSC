import { describe, expect, it } from 'vitest'
import { canManagePresident, findPresident, presidentTitle } from './president'

describe('titre de président', () => {
  it('ajoute l’abréviation du club', () => {
    expect(presidentTitle({ short_name: 'CFSC' })).toBe('Président CFSC')
    expect(presidentTitle({ short_name: '  CFSC ' })).toBe('Président CFSC')
  })
  it('reste lisible sans abréviation (ou avant la migration 041)', () => {
    expect(presidentTitle({ short_name: null })).toBe('Président')
    expect(presidentTitle({ short_name: '' })).toBe('Président')
    expect(presidentTitle({})).toBe('Président')
  })
  it('retrouve le président parmi les membres', () => {
    expect(findPresident([{ id: 'a' }, { id: 'b', is_president: true }])?.id).toBe('b')
    expect(findPresident([{ id: 'a', is_president: false }])).toBeUndefined()
  })
})

describe('canManagePresident (048)', () => {
  it('président en place et admin principal seulement', () => {
    expect(canManagePresident({ is_president: true })).toBe(true)
    expect(canManagePresident({ is_admin: true, is_protected_default: true })).toBe(true)
    expect(canManagePresident({ is_admin: true })).toBe(false)
    expect(canManagePresident({})).toBe(false)
  })
})
