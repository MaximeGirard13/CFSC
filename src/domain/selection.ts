// Les 10 titulaires + file d'attente des remplaçants
import type { DraftEntry, SlotType } from '@/types/database.types'

export const MAX_STARTERS = 10

/** « Il manque X joueur(s) pour atteindre 10. », ou vide au complet (notification et partage WhatsApp) */
export function missingStartersText(starters: number, capacity = MAX_STARTERS) {
  const left = capacity - starters
  return left > 0 ? `Il manque ${left} joueur${left > 1 ? 's' : ''} pour atteindre ${capacity}.` : ''
}

/** Clé d'un sélectionné : id du joueur, ou « guest:Nom » pour un invité */
export type SlotKey = string
export type Draft = { starters: SlotKey[]; substitutes: SlotKey[] }

export const emptyDraft: Draft = { starters: [], substitutes: [] }

export const guestKey = (name: string): SlotKey => `guest:${name.trim()}`
export const isGuest = (key: SlotKey) => key.startsWith('guest:')
export const guestName = (key: SlotKey) => key.slice('guest:'.length)

/** Entrées publiées (triées par rang) ou brouillon (déjà dans l’ordre) */
export function fromEntries(entries: (DraftEntry & { rank?: number })[]): Draft {
  const keys = (type: SlotType) =>
    entries
      .filter((e) => e.slot_type === type)
      .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
      .map((e) => e.player_id ?? guestKey(e.guest_name ?? ''))
  return { starters: keys('starter'), substitutes: keys('substitute') }
}

export function toEntries(draft: Draft): DraftEntry[] {
  const entry = (slot_type: SlotType) => (key: SlotKey) => ({
    slot_type,
    player_id: isGuest(key) ? null : key,
    guest_name: isGuest(key) ? guestName(key) : null,
  })
  return [...draft.starters.map(entry('starter')), ...draft.substitutes.map(entry('substitute'))]
}

const has = (draft: Draft, key: SlotKey) =>
  draft.starters.includes(key) || draft.substitutes.includes(key)

/** Ajoute comme titulaire s'il reste une place, sinon comme remplaçant (jamais pour un invité) */
export function addPlayer(draft: Draft, key: SlotKey): Draft {
  if (has(draft, key)) return draft
  if (draft.starters.length < MAX_STARTERS) return { ...draft, starters: [...draft.starters, key] }
  if (isGuest(key)) return draft
  return { ...draft, substitutes: [...draft.substitutes, key] }
}

export function addSubstitute(draft: Draft, key: SlotKey): Draft {
  if (has(draft, key) || isGuest(key)) return draft
  return { ...draft, substitutes: [...draft.substitutes, key] }
}

/** Retire quelqu'un ; un titulaire est remplacé par le 1er de la file */
export function removePlayer(draft: Draft, key: SlotKey): Draft {
  if (draft.substitutes.includes(key)) {
    return { ...draft, substitutes: draft.substitutes.filter((k) => k !== key) }
  }
  const index = draft.starters.indexOf(key)
  if (index < 0) return draft
  const starters = [...draft.starters]
  const [first, ...substitutes] = draft.substitutes
  if (first) starters.splice(index, 1, first)
  else starters.splice(index, 1)
  return { starters, substitutes }
}

export function demote(draft: Draft, key: SlotKey): Draft {
  if (isGuest(key) || !draft.starters.includes(key)) return draft
  return {
    starters: draft.starters.filter((k) => k !== key),
    substitutes: [...draft.substitutes, key],
  }
}

export function promote(draft: Draft, key: SlotKey): Draft {
  if (!draft.substitutes.includes(key) || draft.starters.length >= MAX_STARTERS) return draft
  return {
    starters: [...draft.starters, key],
    substitutes: draft.substitutes.filter((k) => k !== key),
  }
}

export function moveSubstitute(draft: Draft, key: SlotKey, step: -1 | 1): Draft {
  const from = draft.substitutes.indexOf(key)
  const to = from + step
  if (from < 0 || to < 0 || to >= draft.substitutes.length) return draft
  const substitutes = [...draft.substitutes]
  substitutes.splice(from, 1)
  substitutes.splice(to, 0, key)
  return { ...draft, substitutes }
}

/** Retire automatiquement les absents / blessés */
export const withoutAbsent = (draft: Draft, absentIds: Set<string>) =>
  [...draft.substitutes, ...draft.starters]
    .filter((k) => absentIds.has(k))
    .reduce(removePlayer, draft)

export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b)

/** Au-delà, c'est une autre équipe : les compos sont effacées (migration 061) */
export const MAX_REPLACEMENTS = 4

/** `in` vide : titulaire retiré sans remplaçant, sa place l'attend dans les compos (migration 065) */
export type Replacement = { out: SlotKey; in: SlotKey | null }

/**
 * Remplacements depuis une liste de 10 titulaires (même règle que publish_selection, migrations 061 et 065) :
 * le sortant le plus haut dans la liste est remplacé par l'entrant le plus haut, etc. ; les sortants en trop
 * (liste publiée incomplète) gardent leur place dans les compos en attendant un joueur.
 * `null` si ce n'est pas un remplacement (pas 10 avant, plus de 4 sortants ou plus d'entrants que de sortants) ;
 * tableau vide si les mêmes titulaires sont gardés.
 */
export function replacements(before: SlotKey[], after: SlotKey[]): Replacement[] | null {
  const outgoing = before.filter((k) => !after.includes(k))
  const incoming = after.filter((k) => !before.includes(k))
  if (outgoing.length === 0 && incoming.length === 0) return []
  if (before.length !== MAX_STARTERS || outgoing.length === 0 || outgoing.length > MAX_REPLACEMENTS ||
      incoming.length > outgoing.length) return null
  return outgoing.map((out, i) => ({ out, in: incoming[i] ?? null }))
}

/**
 * Les « anciens » 10 pour repérer un remplacement (migration 063) : les titulaires publiés, plus les joueurs
 * encore dans les compos mais retirés sans remplaçant (blessé, absent, départ).
 */
export function startersBefore(published: SlotKey[], compoKeys: SlotKey[] | undefined): SlotKey[] {
  return [...published, ...(compoKeys ?? []).filter((k) => !published.includes(k))]
}
