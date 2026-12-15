import { useMemo } from 'react'
import { EmptyState, Spinner, buttonClass } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { absenceOn, effectiveStatus } from '@/domain/availability'
import { MAX_STARTERS } from '@/domain/selection'
import { selectionMessage, whatsappUrl } from '@/domain/whatsapp'
import { isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import { useCompositions } from '@/hooks/useCompositions'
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
  const { compositions } = useCompositions(match.id, me.id)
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
    // Changer un des 10 efface les compos proposées (côté serveur, migration 033)
    const before = [...selection.published.starters].sort().join()
    const changed = Boolean(selection.publishedAt) && before !== [...draft.starters].sort().join()
    if (changed && compositions.length > 0) {
      const n = compositions.length
      const final = compositions.some((c) => c.is_final)
      if (!(await confirm({
        title: 'Effacer les compos proposées ?',
        message: (
          <>
            <p>
              Les 10 changent : {n > 1 ? `les ${n} compos proposées seront effacées` : 'la compo proposée sera effacée'},
              avec leurs votes{final ? ', compo définitive comprise' : ''}.
            </p>
            <p className="mt-1">Si ces 10 ont déjà joué ensemble, leur compo de l’Historique sera reproposée par le système.</p>
          </>
        ),
        warning: 'C’est irréversible.',
        confirmLabel: 'Publier et effacer',
      }))) return
    }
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
    draft.starters.map(roster.nameOf),
    draft.substitutes.map(roster.nameOf),
  )
  // Partage : les 10 publiés et à jour, ou (même en brouillon) des 10 incomplets pour annoncer les places restantes
  const upToDate = Boolean(selection.publishedAt) && !dirty && !selection.saved
  const incomplete = draft.starters.length > 0 && draft.starters.length < MAX_STARTERS
  const shareable = me.is_admin && (upToDate || (editable && incomplete))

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
          {/* Partage (admins seulement) juste au-dessus des remplaçants */}
          {shareable && (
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
