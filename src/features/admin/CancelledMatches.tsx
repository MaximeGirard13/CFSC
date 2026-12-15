import { Undo2 } from 'lucide-react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatLongDate, formatTime } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

/** Matchs annulés de la semaine, encore à venir : l'admin peut revenir sur l'annulation */
export function CancelledMatches() {
  const { group, week, timezone } = useApp()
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
    <Card title="Match annulé" subtitle="Tu as changé d’avis ? Tu peux le rétablir.">
      <ul className="space-y-3">
        {cancelled.map((m) => (
          <li key={m.id} className="space-y-2">
            <p className="text-sm">
              <span className="capitalize">{formatLongDate(m.scheduled_at, timezone)}</span> à {formatTime(m.scheduled_at, timezone)}
            </p>
            <Button variant="secondary" className="w-full" disabled={busy || full} onClick={() => void restore(m)}>
              <Undo2 className="size-4" /> Rétablir le match
            </Button>
          </li>
        ))}
      </ul>
      {full && (
        <p className="mt-2 text-sm text-slate-400">
          Il y a déjà {group.max_matches_per_week} match(s) actif(s) cette semaine (le maximum) :
          annule l’autre match d’abord, ou augmente le maximum dans Administration › Réglages.
        </p>
      )}
      {confirmDialog}
    </Card>
  )
}
