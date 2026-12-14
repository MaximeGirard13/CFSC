// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { appLink, rememberReturnPath, takeReturnPath } from './returnPath'

beforeEach(() => localStorage.clear())

describe('Retour vers l’onglet demandé après connexion', () => {
  it('rouvre /dispos une seule fois', () => {
    rememberReturnPath('/dispos', 1000)
    expect(takeReturnPath(2000)).toBe('/dispos')
    expect(takeReturnPath(3000)).toBeNull()
  })

  it('ignore la racine et les adresses inconnues', () => {
    rememberReturnPath('/', 1000)
    expect(takeReturnPath(2000)).toBeNull()
    rememberReturnPath('//evil.example', 1000)
    expect(takeReturnPath(2000)).toBeNull()
  })

  it('oublie un onglet mémorisé il y a plus d’une heure', () => {
    rememberReturnPath('/dispos', 0)
    expect(takeReturnPath(61 * 60 * 1000)).toBeNull()
  })

  it('résiste à une valeur corrompue', () => {
    localStorage.setItem('fdm.returnPath', '{oops')
    expect(takeReturnPath()).toBeNull()
  })

  it('construit un lien absolu vers l’onglet', () => {
    expect(appLink('/dispos')).toBe(`${window.location.origin}/dispos`)
  })
})
