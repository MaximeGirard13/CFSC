import { DndContext, type DragEndEvent } from '@dnd-kit/core'
import { ArrowLeftRight, ChevronDown, Info } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Input } from '@/components/ui/forms'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { MAX_COMPOSITIONS_PER_MEMBER, initialTeams, invertColors, sameLineup, swap, type Teams } from '@/domain/lineup'
import { mvpEnabled } from '@/domain/matchSlots'
import type { SlotKey } from '@/domain/selection'
import { TeamColumn, useTeamSensors } from './TeamColumn'

type Props = {
  starters: SlotKey[]
  /** Propositions encore possibles pour un membre ; null pour un admin (sans limite) */
  remaining?: number | null
  onPropose: (teams: Teams, title: string) => Promise<{ duplicate: boolean }>
  /** Compos déjà proposées pour ce match : proposer la même répartition revient à voter pour elle */
  existing?: { id: string; title: string; teams: Teams; voterIds: string[] }[]
  /** Vote pour une compo existante (mêmes équipes, maillots inversés) */
  onVote?: (id: string) => Promise<unknown>
}

export function LineupEditor({ starters, remaining = null, onPropose, existing = [], onVote }: Props) {
  const { me, roster, group, week } = useApp()
  const [teams, setTeams] = useState(() =>
    initialTeams(starters, (key) => roster.byId.get(key)?.position ?? 'Polyvalent'),
  )
  const [picked, setPicked] = useState<SlotKey | null>(null)
  const [title, setTitle] = useState('')
  const [help, setHelp] = useState(false)
  const { busy, run } = useAction()
  const toast = useToast()
  const sensors = useTeamSensors()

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

  // Mêmes équipes, maillots identiques ou inversés : c'est la même compo, on vote pour elle
  const exact = existing.find((c) => sameLineup(c.teams, teams))
  const flipped = exact ? undefined : existing.find((c) => sameLineup(c.teams, invertColors(teams)))
  const same = exact ?? (onVote ? flipped : undefined)
  const alreadyVoted = same?.voterIds.includes(me.id) ?? false

  const propose = () =>
    run(async () => {
      if (!exact && same && onVote) {
        await onVote(same.id)
        toast(`Ton vote a été ajouté à « ${same.title} » (couleurs inversées), pas de nouvelle compo`)
        return
      }
      const { duplicate } = await onPropose(teams, title)
      toast(duplicate
        ? `Cette répartition existait déjà${same ? ` (« ${same.title} »)` : ''} : ton vote y a été ajouté, pas de nouvelle compo`
        : 'Compo proposée, sans vote : vote pour elle si tu la soutiens')
      setTitle('')
    })

  return (
    <Card title="Composer les équipes"
      action={
        <Button small variant="secondary" onClick={() => setTeams(invertColors)}>
          <ArrowLeftRight className="size-4" /> Inverser les couleurs
        </Button>
      }>
      {/* Aide repliée par défaut : un petit bouton l'affiche ou la referme */}
      <button type="button" aria-expanded={help} aria-controls="aide-compo" onClick={() => setHelp((h) => !h)}
        className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
        <Info className="size-3.5" /> Comment ça marche ?
        <ChevronDown className={`size-3.5 transition-transform ${help ? 'rotate-180' : ''}`} />
      </button>
      {help && (
        <p id="aide-compo" className="mb-2 text-xs text-slate-400">
          Les compos sont ouvertes parce qu’un admin a verrouillé les 10. S’il les rouvre pour remplacer un
          joueur, les compos restent (le nouveau prend sa place) mais les votes repartent de zéro, et tu seras
          prévenu quand ils seront de nouveau verrouillés.
          Glisse un joueur sur un autre, ou touche-les l’un après l’autre. Une nouvelle compo démarre à 0 vote,
          y compris le tien. Si ta répartition a déjà été proposée, tu votes pour elle au lieu d’en créer une nouvelle.
          Une fois la compo définitive choisie, un admin pourra encore inverser les couleurs des maillots.
          Une fois le match terminé, s’il a été jugé équilibré, un admin peut archiver la compo définitive et le score dans
          l’Historique (avec l’homme du match si l’option est activée).
          {mvpEnabled(group, week.match) && ' Le vote se fait sur la carte du match dans l’Historique : il faut donc archiver le match le soir même, sinon personne ne pourra voter.'}
        </p>
      )}
      <DndContext sensors={sensors} onDragEnd={drop}>
        <div className="grid grid-cols-2 gap-2">
          <TeamColumn name="Turquoises" tone="turquoise" keys={teams.turquoise} picked={picked} onPick={pick} />
          <TeamColumn name="Noirs" tone="noire" keys={teams.noire} picked={picked} onPick={pick} />
        </div>
      </DndContext>
      {same && (
        <p role="status" className="mt-3 flex gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/10 p-2 text-xs text-sky-200">
          <Info className="mt-px size-4 shrink-0" />
          <span>
            Cette répartition existe déjà : « {same.title} » ({same.voterIds.length} vote{same.voterIds.length > 1 ? 's' : ''}).{' '}
            {alreadyVoted ? 'Tu as déjà voté pour elle.' : 'Valider ajoutera ton vote à cette compo, sans en créer une nouvelle.'}
            {!exact && <em className="mt-1 block text-sky-300/80">Les couleurs des maillots y sont inversées.</em>}
          </span>
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {!same && (
          <Input aria-label="Titre de la compo" placeholder="Titre (facultatif)" maxLength={60}
            value={title} onChange={(e) => setTitle(e.target.value)} />
        )}
        <Button className={same ? 'w-full' : undefined} disabled={busy || alreadyVoted || (!same && remaining === 0)}
          onClick={propose}>
          {same ? (alreadyVoted ? 'Déjà voté' : 'Voter pour cette compo') : 'Proposer'}
        </Button>
      </div>
      {same ? null : remaining === 0 ? (
        <p className="mt-2 text-xs text-amber-300">
          Tu as déjà proposé {MAX_COMPOSITIONS_PER_MEMBER} compos : supprimes-en une pour en proposer une autre.
          Tu peux toujours voter pour celles des autres.
        </p>
      ) : remaining !== null && (
        <p className="mt-2 text-xs text-slate-400">
          Encore {remaining} proposition{remaining > 1 ? 's' : ''} possible{remaining > 1 ? 's' : ''} sur {MAX_COMPOSITIONS_PER_MEMBER}.
        </p>
      )}
    </Card>
  )
}
