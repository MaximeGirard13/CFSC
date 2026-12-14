import { MAX_STARTERS } from './selection'
import { formatLongDate, formatTime } from './weeks'

type Context = { kickoff: string; timezone: string; venue: string; address: string }

const header = ({ kickoff, timezone, venue, address }: Context) => [
  `📅 ${formatLongDate(kickoff, timezone)} à ${formatTime(kickoff, timezone)}`,
  `📍 ${venue} — ${address}`,
]

const numbered = (names: string[]) => names.map((name, i) => `${i + 1}. ${name}`)

/** Places encore libres parmi les 10 ; null quand les 10 sont au complet */
export function remainingPlacesLine(starters: number, capacity = MAX_STARTERS) {
  const left = capacity - starters
  if (left <= 0) return null
  return `⏳ *Il reste ${left} place${left > 1 ? 's' : ''}* sur ${capacity} !`
}

export function selectionMessage(context: Context, starters: string[], substitutes: string[]) {
  const places = remainingPlacesLine(starters.length)
  return [
    '⚽ *Les 10 du match*',
    ...header(context),
    '',
    ...numbered(starters),
    ...(places ? ['', places] : []),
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

export const availabilityOpenMessage = (context: Context, link: string) =>
  [
    '📣 *Les dispos sont ouvertes !*',
    ...header(context),
    '',
    `Indique si tu viens ou non ici :\n${link}`,
  ].join('\n')

export const inviteMessage = (groupName: string, link: string) =>
  `⚽ Rejoins « ${groupName} » sur l'appli Classico du Mercredi :\n${link}`

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
