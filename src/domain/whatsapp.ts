import { MAX_STARTERS } from './selection'
import { formatLongDate, formatTime } from './weeks'

type Context = { kickoff: string; timezone: string; venue: string; address: string }

const header = ({ kickoff, timezone, venue, address }: Context) => [
  `📅 ${formatLongDate(kickoff, timezone)} à ${formatTime(kickoff, timezone)}`,
  `📍 ${venue} — ${address}`,
]

const numbered = (names: string[]) => names.map((name, i) => `${i + 1}. ${name}`)

export function selectionMessage(context: Context, starters: string[], substitutes: string[]) {
  return [
    '⚽ *Les 10 du match*',
    ...header(context),
    '',
    ...numbered(starters),
    ...(substitutes.length ? ['', '*Remplaçants*', ...numbered(substitutes)] : []),
  ].join('\n')
}

export function compositionMessage(context: Context, title: string, turquoise: string[], noire: string[]) {
  return [
    `⚽ *${title}*`,
    ...header(context),
    '',
    '🟩👕 *Turquoises*',
    ...numbered(turquoise),
    '',
    '⬛👕 *Noirs*',
    ...numbered(noire),
  ].join('\n')
}

/** Réponses déjà reçues : `available` = joueurs qui viennent, `responded` = oui + non */
export type AvailabilityProgress = { available: number; responded: number }

/** Places restantes sur les 10 ; null tant que personne n'a répondu */
export function remainingPlacesLine({ available, responded }: AvailabilityProgress, capacity = MAX_STARTERS) {
  if (responded <= 0) return null
  const left = capacity - available
  if (left <= 0) return `✅ *Complet* (${capacity}/${capacity}) ! Indique quand même ta dispo pour être remplaçant.`
  return `⏳ *Il reste ${left} place${left > 1 ? 's' : ''}* sur ${capacity}.`
}

export const availabilityOpenMessage = (context: Context, link: string, progress?: AvailabilityProgress) => {
  const places = progress ? remainingPlacesLine(progress) : null
  return [
    '📣 *Les dispos sont ouvertes !*',
    ...header(context),
    ...(places ? ['', places] : []),
    '',
    `Indique si tu viens ou non ici :\n${link}`,
  ].join('\n')
}

export const inviteMessage = (groupName: string, link: string) =>
  `⚽ Rejoins « ${groupName} » sur l'appli Classico du Mercredi :\n${link}`

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
