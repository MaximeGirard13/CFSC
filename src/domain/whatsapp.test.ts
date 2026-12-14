import { describe, expect, it } from 'vitest'
import { compositionMessage, remainingPlacesLine, selectionMessage } from './whatsapp'

const context = { kickoff: '2026-12-16T18:30:00Z', timezone: 'Europe/Paris', venue: 'Five Club', address: '1 rue du Stade' }
const names = (n: number) => Array.from({ length: n }, (_, i) => `J${i + 1}`)

describe('message WhatsApp des 10', () => {
  it('reste inchangé quand les 10 sont au complet', () => {
    const text = selectionMessage(context, names(10), ['R1'])
    expect(text).not.toContain('place')
    expect(text).toContain('*Remplaçants*\n1. R1')
  })

  it('indique les places restantes sur 10 sous la liste', () => {
    const text = selectionMessage(context, names(7), [])
    expect(text).toContain('7. J7\n\n⏳ *Il reste 3 places* sur 10 !')
  })

  it('accorde au singulier', () => {
    expect(remainingPlacesLine(9)).toContain('Il reste 1 place*')
    expect(remainingPlacesLine(1)).toContain('Il reste 9 places')
    expect(remainingPlacesLine(11)).toBeNull()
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
