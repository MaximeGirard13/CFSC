import { guestName, isGuest, type SlotKey } from './selection'

/** Nom donné par la base à un joueur anonymisé (RGPD) : on n'en tire pas d'initiales */
export const ANONYMIZED_NAME = 'Joueur anonymisé'

/** Première lettre (ou chiffre) d'un mot, en majuscule ; ignore apostrophes, points, etc. */
const firstLetter = (word: string) => word.match(/[\p{L}\p{N}]/u)?.[0]?.toLocaleUpperCase('fr') ?? ''

const words = (value: string | null | undefined) =>
  (value ?? '').split(/[\s\-–_.]+/).map(firstLetter).filter(Boolean)

/**
 * Initiales affichées dans la pastille quand il n'y a pas de photo : prénom + nom, 2 lettres max.
 * Sans nom de famille, un prénom composé donne ses deux initiales (« Jean-Pierre » → JP).
 * Renvoie null quand il n'y a rien d'exploitable (joueur anonymisé, nom vide).
 */
export function initialsOf(firstName: string | null | undefined, lastName?: string | null) {
  if (!firstName?.trim() || firstName.trim() === ANONYMIZED_NAME) return null
  const first = words(firstName)
  const last = words(lastName)
  const letters = last.length ? [first[0], last[0]] : first.slice(0, 2)
  const result = letters.filter(Boolean).join('')
  return result || null
}

/** Teinte stable (0-359) dérivée d'un identifiant : un joueur garde toujours la même couleur */
export function avatarHue(seed: string) {
  let hash = 0
  for (const char of seed) hash = (hash * 31 + char.codePointAt(0)!) >>> 0
  // 12 teintes espacées de 30° : assez différentes pour distinguer deux voisins
  return (hash % 12) * 30
}

export type AvatarIdentity = { src?: string; initials: string | null; seed: string; president: boolean }

/** De quoi dessiner la pastille d'un sélectionné (joueur, invité ou ancien joueur) */
export function avatarIdentity(
  key: SlotKey,
  player: { first_name: string; last_name: string | null; is_president?: boolean } | undefined,
  src: string | undefined,
): AvatarIdentity {
  if (isGuest(key)) return { initials: initialsOf(guestName(key)), seed: key, president: false }
  return {
    src,
    initials: player ? initialsOf(player.first_name, player.last_name) : null,
    seed: key,
    president: Boolean(player?.is_president),
  }
}
