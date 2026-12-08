import {
  DndContext, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { ArrowLeftRight } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Input } from '@/components/ui/forms'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { initialTeams, invertColors, swap, type Teams } from '@/domain/lineup'
import type { SlotKey } from '@/domain/selection'
import { TeamColumn } from './TeamColumn'

type Props = {
  starters: SlotKey[]
  onPropose: (teams: Teams, title: string) => Promise<{ duplicate: boolean }>
}

export function LineupEditor({ starters, onPropose }: Props) {
  const { roster } = useApp()
  const [teams, setTeams] = useState(() =>
    initialTeams(starters, (key) => roster.byId.get(key)?.position ?? 'Polyvalent'),
  )
  const [picked, setPicked] = useState<SlotKey | null>(null)
  const [title, setTitle] = useState('')
  const { busy, run } = useAction()
  const toast = useToast()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  )

  /** Toucher A puis B les échange */
  const pick = (key: SlotKey) => {
    if (picked && picked !== key) {
      setTeams((t) => swap(t, picked, key))
      setPicked(null)
    } else {
      setPicked(picked === key ? null : key)
    }
  }

  const drop = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) setTeams((t) => swap(t, String(active.id), String(over.id)))
    setPicked(null)
  }

  const propose = () =>
    run(async () => {
      const { duplicate } = await onPropose(teams, title)
      toast(duplicate ? 'Cette répartition existait déjà : ton vote a été ajouté' : 'Compo proposée')
      setTitle('')
    })

  return (
    <Card title="Composer les équipes"
      action={
        <Button small variant="secondary" onClick={() => setTeams(invertColors)}>
          <ArrowLeftRight className="size-4" /> Inverser les couleurs
        </Button>
      }>
      <p className="mb-2 text-xs text-slate-400">Glisse un joueur sur un autre, ou touche-les l’un après l’autre.</p>
      <DndContext sensors={sensors} onDragEnd={drop}>
        <div className="grid grid-cols-2 gap-2">
          <TeamColumn name="Turquoises" tone="turquoise" keys={teams.turquoise} picked={picked} onPick={pick} />
          <TeamColumn name="Noires" tone="noire" keys={teams.noire} picked={picked} onPick={pick} />
        </div>
      </DndContext>
      <div className="mt-3 flex gap-2">
        <Input aria-label="Titre de la compo" placeholder="Titre (facultatif)" maxLength={60}
          value={title} onChange={(e) => setTitle(e.target.value)} />
        <Button disabled={busy} onClick={propose}>Proposer</Button>
      </div>
    </Card>
  )
}
