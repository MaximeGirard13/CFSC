import { useMemo } from 'react'
import { EmptyState, Spinner, buttonClass } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { absenceOn, effectiveStatus } from '@/domain/availability'
import { selectionMessage, whatsappUrl } from '@/domain/whatsapp'
import { isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import { useCompositions } from '@/hooks/useCompositions'
import { useSelection } from '@/hooks/useSelection'
import type { MatchRow } from '@/types/database.types'
import { BenchList } from './BenchList'
import { DraftBar } from './DraftBar'
import { GuestPlayerForm } from './GuestPlayerForm'
import { SelectionLock } from './SelectionLock'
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

  // Cadenas posé : on montre la version publiée, le brouillon éventuel attend l'ouverture du cadenas
  const frozen = Boolean(selection.lockedAt)
  const absentIds = useMemo(
    // Les matchs passés et les 10 verrouillés restent tels qu'ils ont été enregistrés
    () => new Set(locked || frozen ? [] : roster.players.filter((p) => absenceOn(p, day)).map((p) => p.id)),
    [roster.players, day, locked, frozen],
  )
  const { draft, dirty, apply, reset } = useSelectionDraft(
    frozen ? selection.published : selection.saved ?? selection.published, absentIds)
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const editable = me.is_admin && !locked && !frozen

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
  const toggleLock = async () => {
    await run(() => selection.setLocked(!frozen), frozen ? 'Les 10 sont déverrouillés' : 'Les 10 sont verrouillés')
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
  // Partage : seulement la version publiée et à jour (les places manquantes sont dans la notification)
  const shareable = me.is_admin && Boolean(selection.publishedAt) && !dirty && (frozen || !selection.saved)

  return (
    <>
      {!selection.publishedAt && !editable && <EmptyState>Les 10 ne sont pas encore publiés.</EmptyState>}
      {(selection.publishedAt || editable) && (
        <>
          <StartersGrid draft={draft} editable={editable} apply={apply} statusOf={statusOf} locked={frozen}
            notice={(
              <SelectionLock locked={frozen} dirty={dirty} busy={busy} onToggle={() => void toggleLock()}
                canToggle={me.is_admin && !locked && Boolean(selection.publishedAt)} />
            )}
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
