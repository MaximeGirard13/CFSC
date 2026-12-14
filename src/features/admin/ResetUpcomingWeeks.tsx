import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Select } from '@/components/ui/forms'
import { Modal } from '@/components/ui/Modal'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { addWeeks, formatDay, localParts, weekBounds, weekKeyOf } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'

/** Après des essais : les semaines à venir repartent comme neuves (l'historique n'est jamais touché) */
export function ResetUpcomingWeeks() {
  const { group, week, timezone } = useApp()
  const { busy, run } = useAction()
  const toast = useToast()
  const thisWeek = weekKeyOf(localParts(week.now, timezone).day)
  const choices = Array.from({ length: 8 }, (_, i) => addWeeks(thisWeek, i))
  const [from, setFrom] = useState(() => addWeeks(thisWeek, 1))
  const [confirming, setConfirming] = useState(false)
  const monday = formatDay(weekBounds(from).monday)

  const reset = () =>
    run(async () => {
      const result = await unwrap(supabase.rpc('reset_upcoming_weeks', {
        p_group_id: group.id, p_from: weekBounds(from).monday,
      }))
      setConfirming(false)
      const n = result.weeks.length
      toast(n ? `${n} semaine(s) réinitialisée(s)` + (result.skipped ? ` · ${result.skipped} match(s) protégé(s) conservé(s)` : '')
        : 'Rien à réinitialiser')
      await week.refresh()
    })

  return (
    <Card title="Réinitialiser les semaines à venir" subtitle="Après des essais, pour repartir de zéro">
      <Field label="À partir de la semaine du">
        <Select value={from} onChange={(e) => setFrom(e.target.value)}>
          {choices.map((key) => (
            <option key={key} value={key}>lundi {formatDay(weekBounds(key).monday)}</option>
          ))}
        </Select>
      </Field>
      <Button variant="secondary" className="mt-3 w-full" disabled={busy} onClick={() => setConfirming(true)}>
        <RotateCcw className="size-4" /> Réinitialiser…
      </Button>
      {confirming && (
        <Modal title="Tout remettre à zéro ?" onClose={() => setConfirming(false)}>
          <p className="text-sm">
            Pour chaque match à partir du <strong>lundi {monday}</strong>, seront effacés : les dispos, la Sélection
            et l’ouverture choisies, le brouillon et la publication des 10, les compos et leurs votes, et les
            notifications de ces matchs.
          </p>
          <p className="text-sm text-slate-400">
            Chaque match repart vierge à la même heure, avec l’ouverture des dispos par défaut. L’historique, les
            scores, les MVP, les vidéos, les stats et les comptes ne sont jamais touchés. C’est irréversible.
          </p>
          <Button variant="danger" className="w-full" disabled={busy} onClick={reset}>
            Oui, réinitialiser à partir du {monday}
          </Button>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={() => setConfirming(false)}>
            Annuler
          </Button>
        </Modal>
      )}
    </Card>
  )
}
