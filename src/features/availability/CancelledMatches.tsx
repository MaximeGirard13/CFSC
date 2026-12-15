import { CalendarX2, Undo2 } from 'lucide-react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatLongDate, formatTime } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

/**
 * Matchs annulés de la semaine, encore à venir : tout le monde voit l'annulation,
 * seul un admin peut rétablir le match (droit vérifié aussi en base : RLS matches_update).
 */
export function CancelledMatches() {
  const { group, me, week, timezone } = useApp()
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const cancelled = week.matches.filter((m) =>
    m.week_key === week.weekKey && m.cancelled_at && new Date(m.scheduled_at) > week.now)
  if (cancelled.length === 0) return null
  const full = week.weekMatches.length >= group.max_matches_per_week

  const restore = async (match: MatchRow) => {
    const when = `${formatLongDate(match.scheduled_at, timezone)} à ${formatTime(match.scheduled_at, timezone)}`
    if (!(await confirm({
      title: 'Rétablir ce match ?',
      message: `Le match du ${when} redevient actif et le groupe est prévenu. Les dispos déjà données sont conservées.`,
      confirmLabel: 'Rétablir le match',
      cancelLabel: 'Laisser annulé',
    }))) return
    void run(async () => {
      await unwrap(supabase.from('matches').update({ cancelled_at: null }).eq('id', match.id))
      await week.refresh()
      week.selectMatch(match.id)
    }, 'Match rétabli')
  }

  return (
    <>
      {cancelled.map((m) => (
        <Card key={m.id} className="border-rose-900/60">
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-rose-300">
              <CalendarX2 className="size-4" /> Match annulé
            </p>
            <p className="text-sm">
              <span className="capitalize">{formatLongDate(m.scheduled_at, timezone)}</span> à {formatTime(m.scheduled_at, timezone)}
            </p>
            {me.is_admin && (
              <>
                <Button variant="secondary" className="w-full" disabled={busy || full} onClick={() => void restore(m)}>
                  <Undo2 className="size-4" /> Rétablir le match
                </Button>
                {full && (
                  <p className="text-sm text-slate-400">
                    Il y a déjà {group.max_matches_per_week} match(s) actif(s) cette semaine (le maximum) :
                    annule l’autre match d’abord, ou augmente le maximum dans Administration › Réglages.
                  </p>
                )}
              </>
            )}
          </div>
        </Card>
      ))}
      {confirmDialog}
    </>
  )
}
