import { useMemo } from 'react'
import { EmptyState, Spinner, buttonClass } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { absenceOn, effectiveStatus } from '@/domain/availability'
import { selectionMessage, whatsappUrl } from '@/domain/whatsapp'
import { MAX_REPLACEMENTS, MAX_STARTERS, replacements, startersBefore } from '@/domain/selection'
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
    // Les 10 changent : remplacement (1 à 4, compos gardées) ou autre équipe (compos effacées), migration 061
    const reference = compositions.find((c) => c.is_final) ?? compositions[0]
    const before = startersBefore(selection.published.starters,
      reference && [...reference.team_turquoise, ...reference.team_noire])
    const swaps = selection.publishedAt ? replacements(before, draft.starters) : []
    const n = compositions.length
    const final = compositions.some((c) => c.is_final)
    if (swaps && swaps.length > 0 && n > 0) {
      if (!(await confirm({
        title: swaps.length > 1 ? 'Remplacer ces joueurs dans les compos ?' : 'Remplacer ce joueur dans les compos ?',
        message: (
          <>
            <ul className="mb-2 space-y-0.5">
              {swaps.map((s) => (
                <li key={s.out}><strong>{roster.nameOf(s.in)}</strong> remplace <strong>{roster.nameOf(s.out)}</strong></li>
              ))}
            </ul>
            <p>
              {n > 1 ? `Les ${n} compos sont gardées` : 'La compo est gardée'} : chaque entrant prend la place exacte
              du sortant (même équipe, même position). Tous les votes repartent de zéro.
            </p>
            {final && <p className="mt-1">La compo définitive est annulée : elle redevient une compo proposée.</p>}
            <p className="mt-1">
              Quand tu refermes le cadenas, les joueurs du match sont invités à voter à nouveau.
            </p>
          </>
        ),
        confirmLabel: 'Publier le remplacement',
      }))) return
    }
    if (!swaps && n > 0) {
      if (!(await confirm({
        title: 'Effacer les compos proposées ?',
        message: (
          <>
            <p>
              Ce n’est plus un simple remplacement (plus de {MAX_REPLACEMENTS} changements, ou pas 10 titulaires) :{' '}
              {n > 1 ? `les ${n} compos proposées seront effacées` : 'la compo proposée sera effacée'},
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
                canToggle={me.is_admin && !locked && Boolean(selection.publishedAt)}
                fullTeam={selection.published.starters.length === MAX_STARTERS} />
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
