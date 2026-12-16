import type { ConfigurableNotification, NotificationType } from '@/types/database.types'

/** Notifications toujours envoyées, sans réglage pour les couper (suppression du groupe, départ d'un membre,
 * fiche modifiée par un admin) */
export const isAlwaysSent = (type: NotificationType): type is Exclude<NotificationType, ConfigurableNotification> =>
  type === 'group_deletion' || type === 'member_left' || type === 'profile_edited'

/** Onglet à ouvrir quand on touche une notification (même table dans la fonction send-push) */
const PATHS: Record<NotificationType, string> = {
  composition_final: '/compos',
  selection_published: '/les-10',
  availability_opened: '/dispos',
  match_rescheduled: '/',
  group_deletion: '/',
  member_left: '/admin',
  member_joined: '/admin',
  profile_edited: '/compte',
}

/** Adresse ouverte au toucher : l'onglet, et le match concerné (?match=…) pour l'afficher directement */
export const notificationPath = (type: NotificationType, matchId?: string | null) =>
  matchId ? `${PATHS[type]}?match=${encodeURIComponent(matchId)}` : PATHS[type]
