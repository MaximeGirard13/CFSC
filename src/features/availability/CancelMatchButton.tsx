import { CalendarX2 } from 'lucide-react'
import { Button } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatLongDate, formatTime, isLocked } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

/** Annulation d'un match précis, réservée aux admins (droit vérifié aussi en base : RLS matches_update) */
export function CancelMatchButton({ match }: { match: MatchRow }) {
  const { me, week, timezone } = useApp()
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  if (!me.is_admin || match.cancelled_at || isLocked(match, week.now)) return null

  const cancel = async () => {
    const when = `${formatLongDate(match.scheduled_at, timezone)} à ${formatTime(match.scheduled_at, timezone)}`
    if (!(await confirm({
      title: 'Annuler ce match ?',
      message: `Le match du ${when} est annulé et le groupe est prévenu. Tu pourras le rétablir ensuite.`,
      confirmLabel: 'Annuler le match',
      cancelLabel: 'Garder le match',
    }))) return
    void run(async () => {
      await unwrap(supabase.from('matches').update({ cancelled_at: new Date().toISOString() }).eq('id', match.id))
      await week.refresh()
    }, 'Match annulé')
  }

  return (
    <>
      <Button variant="danger" small className="w-full" disabled={busy} onClick={() => void cancel()}>
        <CalendarX2 className="size-4" /> Annuler ce match
      </Button>
      {confirmDialog}
    </>
  )
}
