import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { localParts, toInstant, weekBounds } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

/** Date et heure du match choisi (décalage exceptionnel, limité à la même semaine) */
export function RescheduleForm({ match }: { match: MatchRow }) {
  const { group, week, timezone } = useApp()
  const [value, setValue] = useState(() => localParts(match.scheduled_at, timezone))
  const { busy, run } = useAction()
  const { monday, sunday } = weekBounds(match.week_key)

  const defaultSlot = `${WEEKDAYS[group.match_weekday - 1] ?? ''} à ${group.default_kickoff.slice(0, 5).replace(':', 'h')}`

  const update = (patch: Partial<MatchRow>, success: string) =>
    run(async () => {
      await unwrap(supabase.from('matches').update(patch).eq('id', match.id))
      await week.refresh()
    }, success)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void update({ scheduled_at: toInstant(value.day, value.time, timezone) }, 'Match décalé')
  }

  return (
    <Card
      title="Date et heure de chaque match"
      subtitle={`Réglage par défaut : ${defaultSlot} (modifiable dans Réglages). Ici, tu peux décaler le match choisi en haut, dans la même semaine. Annuler ou rétablir un match se fait dans l’onglet Dispos.`}
    >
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
        <Button type="submit" disabled={busy} className="w-full">Enregistrer</Button>
      </form>
    </Card>
  )
}
