import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Select } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { mvpEnabled } from '@/domain/matchSlots'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

type Choice = 'default' | 'on' | 'off'
const toChoice = (v: boolean | null | undefined): Choice => (v === true ? 'on' : v === false ? 'off' : 'default')

/** Vote « Homme du match » pour ce match : valeur par défaut de son rang (Réglages), ou choix propre */
export function MvpMatchSetting({ match }: { match: MatchRow }) {
  const { group, week } = useApp()
  const { busy, run } = useAction()
  const saved = toChoice(match.mvp_vote)
  const [choice, setChoice] = useState<Choice>(saved)
  const byDefault = mvpEnabled(group, { slot: match.slot, mvp_vote: null })

  const save = () =>
    void run(async () => {
      const mvp_vote = choice === 'default' ? null : choice === 'on'
      await unwrap(supabase.from('matches').update({ mvp_vote }).eq('id', match.id))
      await week.refresh()
    }, 'Enregistré')

  return (
    <Card title="Homme du match">
      <div className="space-y-2">
        <Select aria-label="Vote « Homme du match » pour ce match" value={choice} disabled={busy}
          onChange={(e) => setChoice(e.target.value as Choice)}>
          <option value="default">Par défaut ({byDefault ? 'activé' : 'désactivé'})</option>
          <option value="on">Activé pour ce match</option>
          <option value="off">Désactivé pour ce match</option>
        </Select>
        <p className="text-xs text-slate-400">« Par défaut » suit le réglage de ce match dans Administration › Réglages.</p>
        <div className="flex justify-end">
          <Button small disabled={busy || choice === saved} onClick={save}>Enregistrer</Button>
        </div>
      </div>
    </Card>
  )
}
