import { useState, type FormEvent } from 'react'
import { Undo2 } from 'lucide-react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatLongDate, formatTime, localParts, toInstant, weekBounds } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

/** Date et heure du match choisi : décalage (même semaine), annulation, puis rétablissement au même endroit */
export function RescheduleForm({ match }: { match: MatchRow }) {
  const { group, week, timezone } = useApp()
  const [value, setValue] = useState(() => localParts(match.scheduled_at, timezone))
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const { monday, sunday } = weekBounds(match.week_key)

  const update = (patch: Partial<MatchRow>, success: string) =>
    run(async () => {
      await unwrap(supabase.from('matches').update(patch).eq('id', match.id))
      await week.refresh()
    }, success)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void update({ scheduled_at: toInstant(value.day, value.time, timezone) }, 'Match décalé')
  }

  const cancel = async () => {
    if (await confirm({
      title: 'Annuler ce match ?',
      message: (match.slot ?? 1) === 1
        ? 'Le groupe sera prévenu de l’annulation.'
        : 'Le groupe sera prévenu de l’annulation. Un match 2 ou 3 annulé ne peut pas être rétabli.',
      confirmLabel: 'Annuler le match',
      cancelLabel: 'Garder le match',
    })) {
      // Le match annulé reste affiché ici, avec « Rétablir le match » à la place
      week.selectMatch(match.id)
      void update({ cancelled_at: new Date().toISOString() }, 'Match annulé')
    }
  }

  const cancelled = Boolean(match.cancelled_at)
  // Seul le match 1 se rétablit : un match 2 ou 3 annulé le reste (vérifié aussi en base)
  const restorable = (match.slot ?? 1) === 1
  // Rétablir est impossible si la semaine a déjà son maximum de matchs actifs (vérifié aussi en base)
  const full = week.weekMatches.length >= group.max_matches_per_week
  const restore = async () => {
    const when = `${formatLongDate(match.scheduled_at, timezone)} à ${formatTime(match.scheduled_at, timezone)}`
    if (await confirm({
      title: 'Rétablir ce match ?',
      message: `Le match du ${when} redevient actif et le groupe est prévenu. Les dispos déjà données sont conservées.`,
      confirmLabel: 'Rétablir le match',
      cancelLabel: 'Laisser annulé',
    })) {
      void update({ cancelled_at: null }, 'Match rétabli')
    }
  }

  return (
    <Card title="Date et heure du match" subtitle={cancelled ? 'Match annulé' : undefined}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" required min={monday} max={sunday} value={value.day} disabled={cancelled}
              onChange={(e) => setValue({ ...value, day: e.target.value })} />
          </Field>
          <Field label="Coup d’envoi">
            <Input type="time" required value={value.time} disabled={cancelled}
              onChange={(e) => setValue({ ...value, time: e.target.value })} />
          </Field>
        </div>
        {cancelled ? restorable && (
          <Button variant="secondary" className="w-full" disabled={busy || full} onClick={() => void restore()}>
            <Undo2 className="size-4" /> Rétablir le match
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button type="submit" disabled={busy} className="flex-1">Enregistrer</Button>
            <Button variant="danger" disabled={busy} onClick={cancel}>Annuler le match</Button>
          </div>
        )}
      </form>
      {confirmDialog}
    </Card>
  )
}
