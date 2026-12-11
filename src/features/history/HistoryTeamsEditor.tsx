import {
  DndContext, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { Plus, Trash2, UserRoundPen } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/basics'
import { Input, Select } from '@/components/ui/forms'
import { Modal } from '@/components/ui/Modal'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { TEAM_SIZE, swap, type Teams } from '@/domain/lineup'
import { guestKey, type SlotKey } from '@/domain/selection'
import { displayName } from '@/hooks/usePlayers'
import type { useHistory } from '@/hooks/useHistory'
import type { HistoryRow } from '@/types/database.types'
import { TeamColumn } from '@/features/lineup/TeamColumn'

type Props = { entry: HistoryRow; api: ReturnType<typeof useHistory>; onClose: () => void }

/** Corrige les équipes d'un match archivé : échanger, remplacer, retirer ou ajouter un joueur */
export function HistoryTeamsEditor({ entry, api, onClose }: Props) {
  const { roster } = useApp()
  const [teams, setTeams] = useState<Teams>({
    turquoise: entry.turquoise.map((p) => p.key),
    noire: entry.noire.map((p) => p.key),
  })
  const [picked, setPicked] = useState<SlotKey | null>(null)
  const [other, setOther] = useState('')
  const [guest, setGuest] = useState('')
  const { busy, run } = useAction()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  )

  const inTeams = new Set([...teams.turquoise, ...teams.noire])
  const available = roster.players.filter((p) => !inTeams.has(p.id))
  const side = (key: SlotKey) => (teams.turquoise.includes(key) ? 'turquoise' : 'noire')
  const valid = teams.turquoise.length >= 1 && teams.noire.length >= 1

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

  const chosen = () => (guest.trim() ? guestKey(guest) : other || null)
  const clearChoice = () => { setOther(''); setGuest('') }

  const replace = () => {
    const next = chosen()
    if (!picked || !next) return
    const exchange = (k: SlotKey) => (k === picked ? next : k)
    setTeams((t) => ({ turquoise: t.turquoise.map(exchange), noire: t.noire.map(exchange) }))
    setPicked(null)
    clearChoice()
  }
  const remove = () => {
    if (!picked) return
    setTeams((t) => ({ turquoise: t.turquoise.filter((k) => k !== picked), noire: t.noire.filter((k) => k !== picked) }))
    setPicked(null)
  }
  const add = (to: keyof Teams) => {
    const next = chosen()
    if (!next || teams[to].length >= TEAM_SIZE) return
    setTeams((t) => ({ ...t, [to]: [...t[to], next] }))
    clearChoice()
  }

  const save = async () => {
    const ok = await run(() => api.setTeams(entry.id, teams), 'Équipes corrigées')
    if (ok) onClose()
  }

  return (
    <Modal title="Corriger les équipes" onClose={onClose}>
      <p className="text-xs text-slate-400">
        Glisse un joueur sur un autre, ou touche-les l’un après l’autre pour les échanger. Touche un joueur pour le
        remplacer ou le retirer.
      </p>
      <DndContext sensors={sensors} onDragEnd={drop}>
        <div className="grid grid-cols-2 gap-2">
          <TeamColumn name="Turquoises" tone="turquoise" keys={teams.turquoise} picked={picked} onPick={pick} />
          <TeamColumn name="Noires" tone="noire" keys={teams.noire} picked={picked} onPick={pick} />
        </div>
      </DndContext>

      <div className="space-y-2 rounded-2xl border border-slate-800 p-3">
        <p className="text-sm font-semibold">
          {picked ? `Joueur choisi : ${roster.nameOf(picked)}` : 'Ajouter ou remplacer un joueur'}
        </p>
        <Select aria-label="Joueur du groupe" value={other}
          onChange={(e) => { setOther(e.target.value); setGuest('') }}>
          <option value="">Choisir un joueur du groupe…</option>
          {available.map((p) => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
        </Select>
        <Input aria-label="Nom d’un invité" placeholder="… ou le prénom d’un invité" maxLength={40}
          value={guest} onChange={(e) => { setGuest(e.target.value); setOther('') }} />
        <div className="grid grid-cols-2 gap-2">
          <Button small variant="secondary" disabled={!picked || !chosen()} onClick={replace}>
            <UserRoundPen className="size-4" /> Remplacer
          </Button>
          <Button small variant="ghost" disabled={!picked || busy} onClick={remove}>
            <Trash2 className="size-4" /> Retirer
          </Button>
          <Button small variant="secondary" disabled={!chosen() || teams.turquoise.length >= TEAM_SIZE}
            onClick={() => add('turquoise')}>
            <Plus className="size-4" /> Aux Turquoises
          </Button>
          <Button small variant="secondary" disabled={!chosen() || teams.noire.length >= TEAM_SIZE}
            onClick={() => add('noire')}>
            <Plus className="size-4" /> Aux Noires
          </Button>
        </div>
        {picked && <p className="text-xs text-slate-500">Équipe actuelle : {side(picked) === 'turquoise' ? 'Turquoises' : 'Noires'}</p>}
      </div>

      <p className="text-xs text-slate-400">
        Les votes « homme du match » concernant un joueur retiré sont supprimés.
      </p>
      <Button className="w-full" disabled={busy || !valid} onClick={() => void save()}>Enregistrer les équipes</Button>
    </Modal>
  )
}
