import { useEffect, useRef } from 'react'
import { isAlwaysSent, notificationPath } from '@/domain/notificationPath'
import { formatLongDate, formatTime } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import { showNotification } from '@/services/notifier'
import { claimPushSubscription, pushEnabledHere } from '@/services/push'
import type { ConfigurableNotification, NotificationRow, PlayerRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export const NOTIFICATION_LABELS: Record<ConfigurableNotification, string> = {
  match_rescheduled: 'Match décalé, annulé ou rétabli',
  selection_published: 'Les 10 sont publiés',
  composition_final: 'Compo définitive enregistrée',
  availability_opened: 'Les dispos sont ouvertes (et rappels)',
  member_joined: 'Nouveau membre dans le groupe',
}

/** Notifications réservées aux administrateurs : leur réglage n'est montré qu'à eux */
export const ADMIN_ONLY_NOTIFICATIONS: ConfigurableNotification[] = ['member_joined']

/** Un match annulé puis rétabli garde sa date : seul le statut « annulé » a changé */
export const isRestored = (p: { old?: string; new?: string; cancelled?: boolean }) =>
  !p.cancelled && Boolean(p.old && p.new) && new Date(p.old!).getTime() === new Date(p.new!).getTime()

/** « Il manque X joueur(s) » sous 10 titulaires, sinon invitation à proposer des compos ; vide pour un payload ancien */
export function missingStarters(starters: unknown, capacity = 10) {
  if (typeof starters !== 'number') return ''
  const left = capacity - starters
  return left > 0
    ? ` Il manque ${left} joueur${left > 1 ? 's' : ''} pour atteindre ${capacity}.`
    : ' Pense à proposer ta compo dans l’onglet Compos !'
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
  if (n.type === 'selection_published') {
    return { title: 'Les 10 sont publiés', body: `Va voir si tu es dans la liste !${missingStarters(n.payload.starters)}` }
  }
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

  const items = query.data ?? []
  const unread = items.filter((n) => n.created_at > me.notifications_read_at)

  // Notification système pour les nouveautés arrivées pendant la session
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!query.data) return
    if (seen.current) {
      for (const n of query.data.filter((item) => !seen.current!.has(item.id))) {
        if (!pushEnabledHere() && (isAlwaysSent(n.type) || (me.notification_prefs[n.type]?.push ?? true))) {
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
