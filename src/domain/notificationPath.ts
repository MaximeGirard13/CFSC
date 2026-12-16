import type { NotificationType } from '@/types/database.types'

/** Onglet à ouvrir quand on touche une notification (même table dans la fonction send-push) */
const PATHS: Record<NotificationType, string> = {
  composition_final: '/compos',
  selection_published: '/les-10',
  availability_opened: '/dispos',
  match_rescheduled: '/',
  group_deletion: '/',
}

/** Adresse ouverte au toucher : l'onglet, et le match concerné (?match=…) pour l'afficher directement */
export const notificationPath = (type: NotificationType, matchId?: string | null) =>
  matchId ? `${PATHS[type]}?match=${encodeURIComponent(matchId)}` : PATHS[type]
