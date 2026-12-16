import { describe, expect, it } from 'vitest'
import { compositionMessage, finalCompositionCaption, selectionMessage } from './whatsapp'

const context = { kickoff: '2026-12-16T18:30:00Z', timezone: 'Europe/Paris', venue: 'Five Club', address: '1 rue du Stade' }
const names = (n: number) => Array.from({ length: n }, (_, i) => `J${i + 1}`)

describe('message WhatsApp des 10', () => {
  it('liste les 10 puis les remplaçants, sans mention des places restantes', () => {
    const text = selectionMessage(context, names(7), ['R1'])
    expect(text).toContain('7. J7\n\n*Remplaçants*\n1. R1')
    expect(text).not.toContain('place')
    expect(text).not.toContain('compos')
  })
})

describe('message WhatsApp des 10 au complet', () => {
  it('pas encore verrouillés : pas d’invitation aux compos', () => {
    expect(selectionMessage(context, names(10), ['R1'])).not.toContain('Proposez vos compos')
  })

  it('verrouillés : invite à proposer des compos, avant les remplaçants', () => {
    const text = selectionMessage(context, names(10), ['R1'], true)
    expect(text).toContain('10. J10\n\n👉 Proposez vos compos dans l’onglet *Compos* de l’appli !\n\n*Remplaçants*')
  })
})

describe('message WhatsApp des compos', () => {
  it('nomme les équipes Turquoises et Noirs avec un maillot', () => {
    const text = compositionMessage(context, 'Compo 1', ['Alice'], ['Bob'])
    expect(text).toContain('🟩👕 *Turquoises*\n1. Alice')
    expect(text).toContain('⬛👕 *Noirs*\n1. Bob')
    expect(text).not.toContain('Noires')
  })
})

describe('légende de la compo définitive', () => {
  it('donne le jour et la date du match, heure de Paris, sans l’année', () => {
    expect(finalCompositionCaption('2026-12-09T18:30:00Z', 'Europe/Paris')).toBe('Voici la compo définitive pour le mercredi 9 décembre')
    // Match 2/3 un autre jour ; 23h30 UTC = jeudi 00h30 à Paris
    expect(finalCompositionCaption('2026-12-16T23:30:00Z', 'Europe/Paris')).toBe('Voici la compo définitive pour le jeudi 17 décembre')
  })
})
