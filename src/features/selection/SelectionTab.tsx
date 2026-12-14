import { useMemo } from 'react'
import { EmptyState, Spinner, buttonClass } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { absenceOn, effectiveStatus } from '@/domain/availability'
import { selectionMessage, whatsappUrl } from '@/domain/whatsapp'
import { isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import { useSelection } from '@/hooks/useSelection'
import type { MatchRow } from '@/types/database.types'
import { BenchList } from './BenchList'
import { DraftBar } from './DraftBar'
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
  const { draft, dirty, apply, reset } = useSelectionDraft(selection.saved ?? selection.published, absentIds)
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const editable = me.is_admin && !locked

  if (selection.loading) return <Spinner />

  const statusOf = (id: string) => {
    const player = roster.byId.get(id)
    return player ? effectiveStatus(player, byPlayer.get(id), day) : 'none'
  }

  const publish = async () => {
    if (await run(() => selection.publish(draft), 'Les 10 sont publiés')) reset()
  }
  const saveDraft = async () => {
    if (await run(() => selection.saveDraft(draft), 'Brouillon enregistré')) reset()
  }
  const discardDraft = async () => {
    if (!(await confirm({
      title: 'Abandonner le brouillon ?',
      message: 'Tes changements non publiés seront perdus : on revient à la version publiée des 10.',
      confirmLabel: 'Abandonner',
      cancelLabel: 'Garder le brouillon',
    }))) return
    if (await run(() => selection.discardDraft(), 'Brouillon abandonné')) reset()
  }

  const message = selectionMessage(
    { kickoff: match.scheduled_at, timezone, venue: group.venue_name, address: group.venue_address },
    selection.published.starters.map(roster.nameOf),
    selection.published.substitutes.map(roster.nameOf),
  )

  return (
    <>
      {!selection.publishedAt && !editable && <EmptyState>Les 10 ne sont pas encore publiés.</EmptyState>}
      {(selection.publishedAt || editable) && (
        <>
          <StartersGrid draft={draft} editable={editable} apply={apply} statusOf={statusOf}
            actions={editable && (
              <DraftBar dirty={dirty} savedAt={selection.savedAt} published={Boolean(selection.publishedAt)}
                empty={draft.starters.length === 0} busy={busy} timezone={timezone}
                onCancel={reset} onSave={() => void saveDraft()}
                onDiscard={() => void discardDraft()} onPublish={() => void publish()} />
            )} />
          {/* Partage (admins seulement) juste au-dessus des remplaçants, une fois la version publiée à jour */}
          {me.is_admin && selection.publishedAt && !dirty && !selection.saved && (
            <a href={whatsappUrl(message)} target="_blank" rel="noreferrer" className={`${buttonClass('whatsapp')} w-full`}>
              Partager sur WhatsApp
            </a>
          )}
          <SubstitutesList draft={draft} editable={editable} apply={apply} statusOf={statusOf} />
        </>
      )}
      {editable && <GuestPlayerForm draft={draft} apply={apply} />}
      <BenchList draft={draft} editable={editable} apply={apply} statusOf={statusOf} past={locked} />
      {confirmDialog}
    </>
  )
}
