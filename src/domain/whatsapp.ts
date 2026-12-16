import { MAX_STARTERS } from './selection'
import { formatDayMonth, formatLongDate, formatTime } from './weeks'

type Context = { kickoff: string; timezone: string; venue: string; address: string }

const header = ({ kickoff, timezone, venue, address }: Context) => [
  `📅 ${formatLongDate(kickoff, timezone)} à ${formatTime(kickoff, timezone)}`,
  `📍 ${venue} — ${address}`,
]

const numbered = (names: string[]) => names.map((name, i) => `${i + 1}. ${name}`)

/** `locked` : les 10 sont verrouillés, les compos sont ouvertes (migration 065) */
export function selectionMessage(context: Context, starters: string[], substitutes: string[], locked = false) {
  return [
    '⚽ *Les 10 du match*',
    ...header(context),
    '',
    ...numbered(starters),
    // Les 10 au complet et verrouillés : place aux compos
    ...(locked && starters.length >= MAX_STARTERS ? ['', '👉 Proposez vos compos dans l’onglet *Compos* de l’appli !'] : []),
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

/** Légende de l'image de la compo définitive : « Voici la compo définitive pour le mercredi 9 décembre » */
export const finalCompositionCaption = (kickoff: string, timezone: string) =>
  `Voici la compo définitive pour le ${formatDayMonth(kickoff, timezone)}`

export const availabilityOpenMessage = (context: Context, link: string) =>
  [
    '📣 *Les dispos sont ouvertes !*',
    ...header(context),
    '',
    `Indique si tu viens ou non ici :\n${link}`,
  ].join('\n')

export const inviteMessage = (groupName: string, link: string) =>
  `⚽ Rejoins « ${groupName} » sur l'appli :\n${link}`

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
