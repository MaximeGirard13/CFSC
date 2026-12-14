import { describe, expect, it } from 'vitest'
import { availabilityOpenMessage, compositionMessage, remainingPlacesLine } from './whatsapp'

const context = { kickoff: '2026-12-16T18:30:00Z', timezone: 'Europe/Paris', venue: 'Five Club', address: '1 rue du Stade' }
const link = 'https://cfsc.example/dispos'

describe('message WhatsApp des dispos', () => {
  it('reste inchangé tant que personne n’a répondu', () => {
    const base = availabilityOpenMessage(context, link)
    expect(availabilityOpenMessage(context, link, { available: 0, responded: 0 })).toBe(base)
    expect(base).not.toContain('place')
  })

  it('indique les places restantes sur 10 dès les premières réponses', () => {
    const text = availabilityOpenMessage(context, link, { available: 3, responded: 5 })
    expect(text).toContain('Il reste 7 places')
    expect(text).toContain(link)
    expect(text.indexOf('Il reste')).toBeLessThan(text.indexOf(link))
  })

  it('compte 10 places si seuls des « non » ont répondu', () => {
    expect(remainingPlacesLine({ available: 0, responded: 2 })).toContain('Il reste 10 places')
  })

  it('accorde au singulier et annonce le complet', () => {
    expect(remainingPlacesLine({ available: 9, responded: 9 })).toContain('Il reste 1 place*')
    expect(remainingPlacesLine({ available: 10, responded: 12 })).toContain('Complet')
    expect(remainingPlacesLine({ available: 11, responded: 11 })).toContain('remplaçant')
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
