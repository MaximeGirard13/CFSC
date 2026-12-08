import { useMemo } from 'react'
import { Button, EmptyState, Spinner, buttonClass } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { absenceOn, effectiveStatus } from '@/domain/availability'
import { selectionMessage, whatsappUrl } from '@/domain/whatsapp'
import { isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import { useSelection } from '@/hooks/useSelection'
import type { MatchRow } from '@/types/database.types'
import { BenchList } from './BenchList'
import { GuestPlayerForm } from './GuestPlayerForm'
import { StartersGrid } from './StartersGrid'
import { SubstitutesList } from './SubstitutesList'
import { useSelectionDraft } from './useSelectionDraft'

export function SelectionTab() {
  const { week } = useApp()
  if (!week.match) return <EmptyState>Aucun match cette semaine.</EmptyState>
  return <MatchSelection key={week.match.id} match={week.match} />
}

function MatchSelection({ match }: { match: MatchRow }) {
  const { me, group, roster, week, timezone } = useApp()
  const selection = useSelection(match.id)
  const { byPlayer } = useAvailabilities(match.id)
  const locked = isLocked(match, week.now)
  const day = localParts(match.scheduled_at, timezone).day

  const absentIds = useMemo(
    // Les matchs passés restent tels qu'ils ont été enregistrés
    () => new Set(locked ? [] : roster.players.filter((p) => absenceOn(p, day)).map((p) => p.id)),
    [roster.players, day, locked],
  )
  const { draft, dirty, apply, reset } = useSelectionDraft(selection.published, absentIds)
  const { busy, run } = useAction()
  const editable = me.is_admin && !locked

  if (selection.loading) return <Spinner />

  const statusOf = (id: string) => {
    const player = roster.byId.get(id)
    return player ? effectiveStatus(player, byPlayer.get(id), day) : 'none'
  }

  const publish = async () => {
    if (await run(() => selection.publish(draft), 'Les 10 sont enregistrés')) reset()
  }

  const message = selectionMessage(
    { kickoff: match.scheduled_at, timezone, venue: group.venue_name, address: group.venue_address },
    selection.published.starters.map(roster.nameOf),
    selection.published.substitutes.map(roster.nameOf),
  )

  return (
    <>
      {!selection.publishedAt && !editable && <EmptyState>Les 10 ne sont pas encore enregistrés.</EmptyState>}
      {(selection.publishedAt || editable) && (
        <>
          <StartersGrid draft={draft} editable={editable} apply={apply} statusOf={statusOf} />
          <SubstitutesList draft={draft} editable={editable} apply={apply} statusOf={statusOf} />
        </>
      )}
      {editable && <GuestPlayerForm draft={draft} apply={apply} />}
      <BenchList draft={draft} editable={editable} apply={apply} statusOf={statusOf} past={locked} />

      {selection.publishedAt && !dirty && (
        <a href={whatsappUrl(message)} target="_blank" rel="noreferrer" className={`${buttonClass('whatsapp')} w-full`}>
          Partager sur WhatsApp
        </a>
      )}
      {editable && (dirty || !selection.publishedAt) && (
        <div className="sticky bottom-20 flex gap-2 rounded-2xl border border-amber-500/40 bg-slate-900 p-3">
          <p className="flex-1 self-center text-xs text-amber-200">Brouillon non publié</p>
          {dirty && <Button small variant="ghost" onClick={reset}>Annuler</Button>}
          <Button small disabled={busy || draft.starters.length === 0} onClick={() => void publish()}>
            Enregistrer
          </Button>
        </div>
      )}
    </>
  )
}
