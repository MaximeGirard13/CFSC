import { useEffect, useRef } from 'react'
import { isAlwaysSent, notificationPath } from '@/domain/notificationPath'
import { missingStartersText } from '@/domain/selection'
import { formatLongDate, formatTime } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import { showNotification } from '@/services/notifier'
import { claimPushSubscription, pushEnabledHere } from '@/services/push'
import type { ConfigurableNotification, NotificationRow, NotificationType, PlayerRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export const NOTIFICATION_LABELS: Record<ConfigurableNotification, string> = {
  match_rescheduled: 'Match décalé, annulé ou rétabli',
  selection_published: 'Les 10 sont publiés',
  composition_final: 'Compo définitive enregistrée',
  availability_opened: 'Les dispos sont ouvertes (et rappels)',
  composition_revote: 'Compos ouvertes (10 verrouillés) ou à revoter',
  profile_edited: 'Un admin a modifié ma fiche',
  member_joined: 'Nouveau membre dans le groupe',
  member_left: 'Départ d’un membre',
  archive_reminder: 'Match terminé : rappel pour l’archiver',
}

/** Notifications réservées aux administrateurs : leur réglage n'est montré qu'à eux */
export const ADMIN_ONLY_NOTIFICATIONS: ConfigurableNotification[] = ['member_joined', 'member_left', 'archive_reminder']

/** Réglage de Mon compte (activé par défaut) ; la suppression du groupe passe toujours */
export const isWanted = (prefs: PlayerRow['notification_prefs'], type: NotificationType) =>
  isAlwaysSent(type) || (prefs[type]?.push ?? true)

/** Premier verrouillage des 10 : les compos s'ouvrent (migration 065, même texte dans send-push) */
export const COMPOS_OPENED_TEXT = {
  title: 'Les compos sont ouvertes',
  body: 'Les 10 sont verrouillés : propose ta compo ou vote dans l’onglet Compos !',
}

export const REVOTE_TEXT = {
  title: 'Vote à nouveau pour la compo',
  body: 'Les 10 ont changé après un remplacement : les votes repartent de zéro. Choisis ta compo dans l’onglet Compos !',
}

/** Rappel d'archivage (même texte dans send-push) : sans archivage, pas de vote de l'homme du match */
export function describeArchiveReminder(payload: { mvp?: unknown }) {
  return {
    title: 'Match terminé : pense à l’archiver',
    body: `Archive la compo et le score dans l’Historique (onglet Compos)${
      payload.mvp === true ? ' pour ouvrir le vote de l’homme du match, jusqu’à minuit' : ''}.`,
  }
}

/** Un match annulé puis rétabli garde sa date : seul le statut « annulé » a changé */
export const isRestored = (p: { old?: string; new?: string; cancelled?: boolean }) =>
  !p.cancelled && Boolean(p.old && p.new) && new Date(p.old!).getTime() === new Date(p.new!).getTime()

/** « Il manque X joueur(s) » sous 10 titulaires ; à 10, les compos ouvriront au verrouillage (065) ; vide pour un payload ancien */
export function missingStarters(starters: unknown, capacity = 10) {
  if (typeof starters !== 'number') return ''
  const missing = missingStartersText(starters, capacity)
  return missing
    ? ` ${missing}`
    : ' Les compos ouvriront quand un admin aura verrouillé les 10.'
}

/** « Les 10 sont publiés », ou publiés et verrouillés en une fois (065) ; même texte dans send-push */
export function describeSelectionPublished(payload: { starters?: unknown; locked?: unknown; revote?: unknown }) {
  if (payload.locked === true) {
    return {
      title: 'Les 10 sont publiés et verrouillés',
      body: payload.revote === true
        ? 'Les 10 ont changé : les votes repartent de zéro. Vote à nouveau dans l’onglet Compos !'
        : 'Va voir si tu es dans la liste ! Les compos sont ouvertes : propose ta compo ou vote dans l’onglet Compos.',
    }
  }
  return { title: 'Les 10 sont publiés', body: `Va voir si tu es dans la liste !${missingStarters(payload.starters)}` }
}

/** « Un admin a modifié ta fiche » avec les champs modifiés (même texte dans send-push) */
export function describeProfileEdit(payload: { admin?: unknown; fields?: unknown }) {
  const who = typeof payload.admin === 'string' && payload.admin ? payload.admin : 'Un administrateur'
  const fields = Array.isArray(payload.fields) ? payload.fields.filter((f) => typeof f === 'string') : []
  return {
    title: 'Ta fiche a été modifiée',
    body: `${who} a modifié ${fields.length ? `: ${fields.join(', ')}` : 'ta fiche'}. Ton profil est commun : c’est valable dans tous tes groupes.`,
  }
}

export function describeNotification(n: NotificationRow, timezone: string) {
  const when = (iso?: string) => (iso ? `${formatLongDate(iso, timezone)} à ${formatTime(iso, timezone)}` : '')
  if (n.type === 'member_joined') {
    return { title: 'Nouveau membre', body: `${n.payload.name ?? 'Quelqu’un'} a rejoint le groupe.` }
  }
  if (n.type === 'profile_edited') return describeProfileEdit(n.payload)
  if (n.type === 'composition_revote') return n.payload.opened === true ? COMPOS_OPENED_TEXT : REVOTE_TEXT
  if (n.type === 'archive_reminder') return describeArchiveReminder(n.payload)
  if (n.type === 'member_left') {
    return { title: 'Départ d’un membre', body: `${n.payload.name ?? 'Un membre'} a quitté le groupe.` }
  }
  if (n.type === 'group_deletion') {
    if (n.payload.cancelled) {
      return { title: 'Suppression du groupe annulée', body: `${n.payload.group_name ?? 'Le groupe'} continue, tout redevient normal.` }
    }
    return {
      title: 'Le groupe va être supprimé',
      body: `${n.payload.group_name ?? 'Le groupe'} sera effacé le ${n.payload.scheduled_for ? formatLongDate(n.payload.scheduled_for, timezone) : ''}. Exporte tes données d’ici là si tu veux les garder (Mon compte › Données & RGPD).`,
    }
  }
  if (n.type === 'match_rescheduled') {
    if (n.payload.cancelled) return { title: 'Match annulé', body: `Le match du ${when(n.payload.old)} est annulé.` }
    // Annulation annulée : même date avant et après
    if (isRestored(n.payload)) return { title: 'Match rétabli', body: `Le match du ${when(n.payload.new)} a bien lieu finalement.` }
    return { title: 'Match décalé', body: `Nouveau rendez-vous : ${when(n.payload.new)}.` }
  }
  if (n.type === 'availability_opened') {
    if (n.payload.reminder) {
      return { title: 'Rappel : donne ta dispo', body: `Tu n’as pas encore dit si tu viens au match du ${when(n.payload.scheduled_at)}.` }
    }
    return {
      title: 'Les dispos sont ouvertes',
      body: `Dis si tu viens au match du ${when(n.payload.scheduled_at)}.`,
    }
  }
  if (n.type === 'selection_published') return describeSelectionPublished(n.payload)
  return { title: 'Compo définitive', body: `« ${n.payload.title ?? ''} » a été retenue.` }
}

export function useNotifications(me: PlayerRow, timezone: string, logoUrl?: string | null) {
  const query = useRealtimeQuery<NotificationRow[]>(
    `notifications:${me.group_id}`,
    () => unwrap(
      supabase.from('notifications_feed').select('*').eq('group_id', me.group_id)
        .order('created_at', { ascending: false }).limit(30),
    ),
    ['notifications_feed'],
  )
  // Ce téléphone reçoit les notifications push du compte connecté (et plus celles d'un ancien compte)
  useEffect(() => {
    claimPushSubscription(me.id).catch(() => {})
  }, [me.id])

  // Une notification coupée dans Mon compte n'apparaît pas non plus dans la cloche
  const items = (query.data ?? []).filter((n) => isWanted(me.notification_prefs, n.type))
  const unread = items.filter((n) => n.created_at > me.notifications_read_at)

  // Notification système pour les nouveautés arrivées pendant la session
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!query.data) return
    if (seen.current) {
      for (const n of query.data.filter((item) => !seen.current!.has(item.id))) {
        if (!pushEnabledHere() && isWanted(me.notification_prefs, n.type)) {
          const { title, body } = describeNotification(n, timezone)
          void showNotification(title, body, n.id, notificationPath(n.type, n.match_id), logoUrl)
        }
      }
    }
    seen.current = new Set(query.data.map((n) => n.id))
  }, [query.data, me.notification_prefs, timezone, logoUrl])

  return {
    items,
    unreadCount: unread.length,
    markAllRead: async () => {
      if (!unread.length) return
      await unwrap(
        supabase.from('players').update({ notifications_read_at: new Date().toISOString() }).eq('id', me.id),
      )
    },
  }
}
