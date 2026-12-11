import type { NotificationType } from '@/types/database.types'

/** Onglet à ouvrir quand on touche une notification (même table dans la fonction send-push) */
export const notificationPath = (type: NotificationType) =>
  ({
    composition_final: '/compos',
    selection_published: '/les-10',
    availability_opened: '/dispos',
    match_rescheduled: '/',
  })[type]
