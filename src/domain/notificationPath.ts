import type { ConfigurableNotification, NotificationType } from '@/types/database.types'

/** Notification toujours envoyée, sans réglage pour la couper : la suppression du groupe (information obligatoire) */
export const isAlwaysSent = (type: NotificationType): type is Exclude<NotificationType, ConfigurableNotification> =>
  type === 'group_deletion'

/** Onglet à ouvrir quand on touche une notification (même table dans la fonction send-push) */
const PATHS: Record<NotificationType, string> = {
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

/** Adresse ouverte au toucher : l'onglet, et le match concerné (?match=…) pour l'afficher directement */
export const notificationPath = (type: NotificationType, matchId?: string | null) =>
  matchId ? `${PATHS[type]}?match=${encodeURIComponent(matchId)}` : PATHS[type]
