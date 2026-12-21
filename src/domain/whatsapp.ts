import { missingStartersText } from './selection'
import { formatDayMonth, formatLongDate, formatTime } from './weeks'

type Context = { kickoff: string; timezone: string; venue: string; address: string }

const header = ({ kickoff, timezone, venue, address }: Context) => [
  `📅 ${formatLongDate(kickoff, timezone)} à ${formatTime(kickoff, timezone)}`,
  `📍 ${venue} — ${address}`,
]

const numbered = (names: string[]) => names.map((name, i) => `${i + 1}. ${name}`)

/** Même règle que la notification « Les 10 sont publiés » : joueurs manquants, ou complet et rendez-vous aux compos */
const selectionStatus = (starters: number, locked: boolean) => {
  const missing = missingStartersText(starters)
  if (missing) return `⏳ ${missing}`
  return locked
    ? '✅ *C’est complet !* Rendez-vous dans l’onglet *Compos* de l’appli pour proposer ta compo ou voter.'
    : '✅ *C’est complet !* Rendez-vous dans l’onglet *Compos* de l’appli dès qu’un admin aura verrouillé les 10.'
}

/** `locked` : les 10 sont verrouillés, les compos sont ouvertes (migration 065) */
export function selectionMessage(context: Context, starters: string[], substitutes: string[], locked = false) {
  return [
    '⚽ *Les 10 du match*',
    ...header(context),
    '',
    ...numbered(starters),
    '',
    selectionStatus(starters.length, locked),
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

/** Sondage habituel du groupe, en texte : un lien wa.me ne peut pas créer de sondage natif */
const availabilityPoll = ['📊 *Tu viens ?*', 'oui ⚽', 'non 🏝️', 'blessé 🩼', '3eme 🍻']

export const availabilityOpenMessage = (context: Context, link: string) =>
  [
    '📣 *Les dispos sont ouvertes !*',
    ...header(context),
    '',
    `Indique si tu viens ou non ici :\n${link}`,
    '',
    ...availabilityPoll,
  ].join('\n')

export const inviteMessage = (groupName: string, link: string) =>
  `⚽ Rejoins « ${groupName} » sur l'appli :\n${link}`

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
