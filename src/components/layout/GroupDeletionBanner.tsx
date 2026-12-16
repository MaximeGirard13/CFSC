import { useApp } from '@/context/AppContext'
import { daysUntil, deletionScheduled } from '@/domain/groupDeletion'
import { formatLongDate } from '@/domain/weeks'

/** Visible de tous les membres pendant le délai de 30 jours (migration 052) */
export function GroupDeletionBanner() {
  const { group, timezone } = useApp()
  if (!deletionScheduled(group)) return null
  const due = group.deletion_scheduled_for!
  const days = daysUntil(due)
  return (
    <p role="alert" className="rounded-xl bg-rose-500/15 p-3 text-sm text-rose-200">
      <strong>Ce groupe va être supprimé le {formatLongDate(due, timezone)}</strong>
      {days > 0 && ` (dans ${days} jour${days > 1 ? 's' : ''})`}. Il est gelé : plus rien ne peut y être modifié.
      Pour garder tes données, exporte-les dans Mon compte › Données &amp; RGPD.
    </p>
  )
}
