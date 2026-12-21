import { describe, expect, it } from 'vitest'
import { availabilityOpenMessage, compositionMessage, finalCompositionCaption, selectionMessage } from './whatsapp'

const context = { kickoff: '2026-12-16T18:30:00Z', timezone: 'Europe/Paris', venue: 'Five Club', address: '1 rue du Stade' }
const names = (n: number) => Array.from({ length: n }, (_, i) => `J${i + 1}`)

describe('message WhatsApp des 10', () => {
  it('incomplets : dit combien de joueurs manquent, comme la notification, avant les remplaçants', () => {
    const text = selectionMessage(context, names(7), ['R1'])
    expect(text).toContain('7. J7\n\n⏳ Il manque 3 joueurs pour atteindre 10.\n\n*Remplaçants*\n1. R1')
    expect(text).not.toContain('complet')
    expect(selectionMessage(context, names(9), [])).toContain('Il manque 1 joueur pour atteindre 10.')
  })

  it('au complet mais pas verrouillés : rendez-vous aux compos après le verrouillage', () => {
    const text = selectionMessage(context, names(10), [])
    expect(text).toContain('10. J10\n\n✅ *C’est complet !* Rendez-vous dans l’onglet *Compos* de l’appli dès qu’un admin aura verrouillé les 10.')
    expect(text).not.toContain('Il manque')
  })

  it('au complet et verrouillés : rendez-vous aux compos tout de suite', () => {
    const text = selectionMessage(context, names(10), ['R1'], true)
    expect(text).toContain('✅ *C’est complet !* Rendez-vous dans l’onglet *Compos* de l’appli pour proposer ta compo ou voter.\n\n*Remplaçants*')
  })
})

describe('message WhatsApp d’ouverture des dispos', () => {
  it('garde le texte et le lien, puis ajoute le sondage, une option par ligne', () => {
    const text = availabilityOpenMessage(context, 'https://exemple.fr/dispos')
    expect(text).toMatch(/^📣 \*Les dispos sont ouvertes !\*\n📅 /)
    expect(text.endsWith(
      'Indique si tu viens ou non ici :\nhttps://exemple.fr/dispos\n\n📊 *Tu viens ?*\noui ⚽\nnon 🏝️\nblessé 🩼\n3eme 🍻',
    )).toBe(true)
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
