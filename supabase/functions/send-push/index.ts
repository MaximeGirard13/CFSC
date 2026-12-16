// Fonction Edge Supabase : envoie une notification push aux téléphones abonnés du groupe
// (et aux téléphones de ses membres abonnés depuis un autre de leurs groupes).
// Appelée par la base (trigger sur notifications_feed) avec l'en-tête secret x-webhook-secret.
//
// Secrets à définir (Supabase > Edge Functions > Secrets) :
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:…), WEBHOOK_SECRET
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis automatiquement.
//
// Déploiement : désactiver « Verify JWT » (l'appel est protégé par WEBHOOK_SECRET).

import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

type NotificationRecord = {
  id: string
  group_id: string
  match_id?: string | null
  type: 'match_rescheduled' | 'selection_published' | 'composition_final' | 'availability_opened' | 'group_deletion' | 'member_left' | 'member_joined' | 'profile_edited' | 'composition_revote' | 'archive_reminder'
  payload: Record<string, unknown>
  /** Destinataires (ex. joueurs cochés en mode Sélection) ; absent = tout le groupe */
  recipient_ids?: string[] | null
}

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT')!,
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

const when = (iso: unknown, timeZone: string) => {
  if (typeof iso !== 'string') return ''
  const date = new Date(iso)
  const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(date)
  const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone }).format(date)
  return `${day} à ${time}`
}

/** Même texte que missingStarters dans l'appli (joueurs manquants ou invitation aux compos) */
const missingStarters = (starters: unknown, capacity = 10) => {
  if (typeof starters !== 'number') return ''
  const left = capacity - starters
  return left > 0
    ? ` Il manque ${left} joueur${left > 1 ? 's' : ''} pour atteindre ${capacity}.`
    : ' Les compos ouvriront quand un admin aura verrouillé les 10.'
}

/** Mêmes textes que dans l'appli (describeNotification) */
function describe(record: NotificationRecord, timeZone: string) {
  const { payload } = record
  switch (record.type) {
    case 'archive_reminder':
      // Même texte que describeArchiveReminder dans l'appli
      return {
        title: 'Match terminé : pense à l’archiver',
        body: `Archive la compo et le score dans l’Historique (onglet Compos)${
          payload.mvp === true ? ' pour ouvrir le vote de l’homme du match, jusqu’à minuit' : ''}.`,
      }
    case 'composition_revote':
      // Mêmes textes que COMPOS_OPENED_TEXT et REVOTE_TEXT dans l'appli
      if (payload.opened === true) {
        return {
          title: 'Les compos sont ouvertes',
          body: 'Les 10 sont verrouillés : propose ta compo ou vote dans l’onglet Compos !',
        }
      }
      return {
        title: 'Vote à nouveau pour la compo',
        body: 'Les 10 ont changé après un remplacement : les votes repartent de zéro. Choisis ta compo dans l’onglet Compos !',
      }
    case 'profile_edited': {
      // Même texte que describeProfileEdit dans l'appli
      const who = typeof payload.admin === 'string' && payload.admin ? payload.admin : 'Un administrateur'
      const fields = Array.isArray(payload.fields) ? payload.fields.filter((f) => typeof f === 'string') : []
      return {
        title: 'Ta fiche a été modifiée',
        body: `${who} a modifié ${fields.length ? `: ${fields.join(', ')}` : 'ta fiche'}. Ton profil est commun : c’est valable dans tous tes groupes.`,
      }
    }
    case 'member_joined':
      return { title: 'Nouveau membre', body: `${typeof payload.name === 'string' ? payload.name : 'Quelqu’un'} a rejoint le groupe.` }
    case 'member_left':
      return { title: 'Départ d’un membre', body: `${typeof payload.name === 'string' ? payload.name : 'Un membre'} a quitté le groupe.` }
    case 'group_deletion': {
      const name = typeof payload.group_name === 'string' ? payload.group_name : 'Le groupe'
      if (payload.cancelled) return { title: 'Suppression du groupe annulée', body: `${name} continue, tout redevient normal.` }
      const day = typeof payload.scheduled_for === 'string'
        ? new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(new Date(payload.scheduled_for))
        : ''
      return { title: 'Le groupe va être supprimé', body: `${name} sera effacé le ${day}. Exporte tes données d’ici là si tu veux les garder (Mon compte › Données & RGPD).` }
    }
    case 'match_rescheduled':
      if (payload.cancelled) return { title: 'Match annulé', body: `Le match du ${when(payload.old, timeZone)} est annulé.` }
      // Annulation annulée : même date avant et après
      if (typeof payload.old === 'string' && typeof payload.new === 'string'
        && new Date(payload.old).getTime() === new Date(payload.new).getTime()) {
        return { title: 'Match rétabli', body: `Le match du ${when(payload.new, timeZone)} a bien lieu finalement.` }
      }
      return { title: 'Match décalé', body: `Nouveau rendez-vous : ${when(payload.new, timeZone)}.` }
    case 'availability_opened':
      if (payload.reminder) {
        return { title: 'Rappel : donne ta dispo', body: `Tu n’as pas encore dit si tu viens au match du ${when(payload.scheduled_at, timeZone)}.` }
      }
      return { title: 'Les dispos sont ouvertes', body: `Dis si tu viens au match du ${when(payload.scheduled_at, timeZone)}.` }
    case 'selection_published':
      // Même texte que describeSelectionPublished dans l'appli
      if (payload.locked === true) {
        return {
          title: 'Les 10 sont publiés et verrouillés',
          body: payload.revote === true
            ? 'Les 10 ont changé : les votes repartent de zéro. Vote à nouveau dans l’onglet Compos !'
            : 'Va voir si tu es dans la liste ! Les compos sont ouvertes : propose ta compo ou vote dans l’onglet Compos.',
        }
      }
      return { title: 'Les 10 sont publiés', body: `Va voir si tu es dans la liste !${missingStarters(payload.starters)}` }
    default:
      return { title: 'Compo définitive', body: `« ${String(payload.title ?? '')} » a été retenue.` }
  }
}

/** Onglet ouvert au toucher de la notification (même table que notificationPath dans l'appli) */
const PATHS: Record<NotificationRecord['type'], string> = {
  composition_final: '/compos',
  composition_revote: '/compos',
  archive_reminder: '/compos',
  selection_published: '/les-10',
  availability_opened: '/dispos',
  match_rescheduled: '/',
  group_deletion: '/',
  member_left: '/admin',
  member_joined: '/admin',
  profile_edited: '/compte',
}

Deno.serve(async (request) => {
  if (request.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 })
  }
  const { record } = (await request.json()) as { record?: NotificationRecord }
  if (!record?.group_id) return new Response('ignored', { status: 200 })

  const { data: group } = await supabase.from('groups').select('timezone, logo_url').eq('id', record.group_id).single()
  const { data: players } = await supabase
    .from('players').select('id, user_id, notification_prefs')
    .eq('group_id', record.group_id).is('deleted_at', null).is('anonymized_at', null)

  // Une personne qui a désactivé ce type de notification n'est pas dérangée
  const targeted = Array.isArray(record.recipient_ids) ? new Set(record.recipient_ids) : null
  const wanted = (players ?? [])
    .filter((p) => !targeted || targeted.has(p.id))
    // Seule la suppression du groupe est toujours envoyée (information obligatoire) ; le reste suit Mon compte
    .filter((p) => record.type === 'group_deletion'
      || (p.notification_prefs as Record<string, { push?: boolean }>)?.[record.type]?.push !== false)
  if (wanted.length === 0) return new Response('nobody', { status: 200 })

  // Un téléphone est abonné via une seule fiche (celle du groupe ouvert en dernier) : il reçoit aussi
  // les notifications des autres groupes de la même personne, d'où la recherche par compte.
  const users = [...new Set(wanted.map((p) => p.user_id).filter((id): id is string => Boolean(id)))]
  const { data: sameUser } = users.length
    ? await supabase.from('players').select('id').in('user_id', users).is('deleted_at', null).is('anonymized_at', null)
    : { data: [] }
  const playerIds = [...new Set([...wanted.map((p) => p.id), ...(sameUser ?? []).map((p) => p.id)])]

  const { data: subscriptions } = await supabase
    .from('push_subscriptions').select('id, endpoint, p256dh, auth').in('player_id', playerIds)

  const message = JSON.stringify({ ...describe(record, group?.timezone ?? 'Europe/Paris'), tag: record.id, type: record.type, url: (PATHS[record.type] ?? '/') + (record.match_id ? `?match=${encodeURIComponent(record.match_id)}` : ''), match: record.match_id ?? undefined, group: record.group_id, icon: group?.logo_url ?? undefined })
  const expired: string[] = []
  let sent = 0

  await Promise.all((subscriptions ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message,
        { TTL: 60 * 60 * 12 },
      )
      sent++
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) expired.push(s.id) // appareil désinscrit
      else console.error('push failed', status)
    }
  }))

  if (expired.length) await supabase.from('push_subscriptions').delete().in('id', expired)
  return new Response(JSON.stringify({ sent, removed: expired.length }), { status: 200 })
})
