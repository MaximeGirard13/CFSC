import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { localParts, toInstant, weekBounds } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

/** Décalage exceptionnel, limité à la même semaine */
export function RescheduleForm({ match }: { match: MatchRow }) {
  const { week, timezone } = useApp()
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
      message: 'Le groupe sera prévenu de l’annulation.',
      confirmLabel: 'Annuler le match',
      cancelLabel: 'Garder le match',
    })) {
      void update({ cancelled_at: new Date().toISOString() }, 'Match annulé')
    }
  }

  return (
    <Card title="Date et heure du match">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" required min={monday} max={sunday} value={value.day}
              onChange={(e) => setValue({ ...value, day: e.target.value })} />
          </Field>
          <Field label="Coup d’envoi">
            <Input type="time" required value={value.time}
              onChange={(e) => setValue({ ...value, time: e.target.value })} />
          </Field>
        </div>
        <div className="flex gap-2">
          <Button type="submit" disabled={busy} className="flex-1">Enregistrer</Button>
          <Button variant="danger" disabled={busy} onClick={cancel}>Annuler le match</Button>
        </div>
      </form>
      {confirmDialog}
    </Card>
  )
}
