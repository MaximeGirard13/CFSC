// Fenêtre de saisie (miroir de can_edit_availability en SQL) et statut effectif
import type { AvailabilityStatus, DirectoryRow, MatchRow } from '@/types/database.types'
import { isLocked, type DayKey } from './weeks'

type Windowed = Pick<
  MatchRow,
  'scheduled_at' | 'duration_min' | 'availability_mode' | 'availability_opens_at' | 'cancelled_at'
>

export function isWindowOpen(match: Windowed, playerId: string, earlyIds: string[], now: Date) {
  if (match.cancelled_at || isLocked(match, now)) return false
  if (match.availability_mode === 'all') return true
  if (match.availability_mode === 'players') return earlyIds.includes(playerId)
  const opensAt = new Date(match.availability_opens_at ?? match.scheduled_at).getTime()
  return now.getTime() >= opensAt
}

/** Ouvert à tout le groupe (et non à une sélection de joueurs) */
export function isOpenForEveryone(match: Windowed, now: Date) {
  if (match.cancelled_at || isLocked(match, now)) return false
  if (match.availability_mode === 'all') return true
  if (match.availability_mode === 'players') return false
  return now.getTime() >= new Date(match.availability_opens_at ?? match.scheduled_at).getTime()
}

export function canEditAvailability(
  match: Windowed,
  targetId: string,
  me: { id: string; is_admin: boolean },
  earlyIds: string[],
  now: Date,
) {
  if (match.cancelled_at || isLocked(match, now)) return false
  if (me.is_admin) return true
  return targetId === me.id && isWindowOpen(match, me.id, earlyIds, now)
}

export type EffectiveStatus = AvailabilityStatus | 'injured' | 'long_absent' | 'none'

type Absences = Pick<
  DirectoryRow,
  | 'is_injured' | 'injured_since' | 'injured_until'
  | 'is_long_absent' | 'long_absent_since' | 'long_absent_until'
>

const covers = (active: boolean, since: string | null, until: string | null, day: DayKey) =>
  active && (!since || day >= since) && (!until || day <= until)

export function absenceOn(player: Absences, day: DayKey): 'injured' | 'long_absent' | null {
  if (covers(player.is_injured, player.injured_since, player.injured_until, day)) return 'injured'
  if (covers(player.is_long_absent, player.long_absent_since, player.long_absent_until, day)) {
    return 'long_absent'
  }
  return null
}

/**
 * Une absence ou une blessure prime sur la disponibilité saisie.
 * `recorded` = absence notée pour ce match (match_absences, figée au coup d'envoi) :
 * null si le joueur n'était pas absent ce jour-là, undefined si on ne la connaît pas
 * (match à venir, match d'avant la migration 067, membre non admin) : on se fie alors à sa fiche.
 */
export function effectiveStatus(
  player: Absences,
  saved: AvailabilityStatus | undefined,
  matchDay: DayKey,
  recorded?: 'injured' | 'long_absent' | null,
): EffectiveStatus {
  const absence = recorded === undefined ? absenceOn(player, matchDay) : recorded
  return absence ?? saved ?? 'none'
}

export function countStatuses(statuses: EffectiveStatus[]) {
  const counts = { available: 0, unavailable: 0, absent: 0, none: 0 }
  for (const status of statuses) {
    if (status === 'injured' || status === 'long_absent') counts.absent++
    else counts[status]++
  }
  return counts
}

export function statusLabel(status: EffectiveStatus, past: boolean) {
  const labels: Record<EffectiveStatus, string> = {
    available: 'Disponible',
    unavailable: 'Indisponible',
    injured: 'Blessé',
    long_absent: 'Absent longue durée',
    none: past ? 'Non répondu' : 'Sans statut',
  }
  return labels[status]
}

/** Délai minimum entre deux rappels des dispos (même valeur que remind_availability en SQL) */
export const REMINDER_COOLDOWN_MS = 3 * 60 * 60 * 1000

/** Prochain rappel possible, ou null si on peut relancer maintenant */
export function nextReminderAt(match: Pick<MatchRow, 'availability_reminded_at'>, now: Date) {
  if (!match.availability_reminded_at) return null
  const next = new Date(new Date(match.availability_reminded_at).getTime() + REMINDER_COOLDOWN_MS)
  return next > now ? next : null
}

/**
 * Joueurs que le rappel des dispos relancera (miroir de remind_availability en SQL) : ceux qui peuvent
 * déjà répondre, sans réponse ni absence ce jour-là, sauf l'admin qui relance.
 */
export function reminderTargets(
  match: Windowed,
  rows: { player: { id: string }; status: EffectiveStatus }[],
  meId: string,
  earlyIds: string[],
  now: Date,
) {
  return rows
    .filter(({ player, status }) => status === 'none' && player.id !== meId)
    .filter(({ player }) => isWindowOpen(match, player.id, earlyIds, now))
    .map(({ player }) => player.id)
}
