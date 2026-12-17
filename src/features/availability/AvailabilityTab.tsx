import { useState } from 'react'
import { EmptyState, Spinner } from '@/components/ui/basics'
import { SearchField } from '@/components/ui/SearchField'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { canEditAvailability, countStatuses, effectiveStatus, reminderTargets } from '@/domain/availability'
import { compareByName, matchesSearch } from '@/domain/names'
import { isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import type { AvailabilityStatus } from '@/types/database.types'
import { AvailabilityReminder } from './AvailabilityReminder'
import { AvailabilityRow } from './AvailabilityRow'
import { OpeningBanner } from './OpeningBanner'
import { StatusCounters } from './StatusCounters'

export function AvailabilityTab() {
  const { me, roster, week, timezone } = useApp()
  const match = week.match
  const availabilities = useAvailabilities(match?.id)
  const { busy, run } = useAction()
  const [query, setQuery] = useState('')

  if (!match) return <EmptyState>Aucun match cette semaine.</EmptyState>
  if (availabilities.loading) return <Spinner />

  const day = localParts(match.scheduled_at, timezone).day
  const past = isLocked(match, week.now)
  const earlyIds = week.earlyIds(match.id)
  const rows = roster.players.map((player) => ({
    player,
    status: effectiveStatus(player, availabilities.byPlayer.get(player.id), day,
      past ? availabilities.recordedAbsence(player.id) : undefined),
  }))
  // Ma ligne en premier, puis les autres par ordre alphabétique
  rows.sort((a, b) => Number(b.player.id === me.id) - Number(a.player.id === me.id) || compareByName(a.player, b.player))
  // La recherche ne filtre que la liste : compteurs et relance portent toujours sur tout le groupe
  const searching = query.trim() !== ''
  const shown = searching ? rows.filter((r) => matchesSearch(r.player, query)) : rows

  // Rappel des dispos : admins, match à venir dont les dispos sont ouvertes (à tous ou à la Sélection)
  const canRemind = me.is_admin && !past && !match.cancelled_at &&
    (match.availability_mode !== 'default' || week.now >= new Date(match.availability_opens_at ?? match.scheduled_at))

  const change = (playerId: string, status: AvailabilityStatus | null) =>
    void run(() => availabilities.setStatus(playerId, status))

  return (
    <>
      <OpeningBanner match={match} />
      {canRemind && (
        <AvailabilityReminder match={match} targets={reminderTargets(match, rows, me.id, earlyIds, week.now)} />
      )}
      <StatusCounters counts={countStatuses(rows.map((r) => r.status))} past={past} />
      <SearchField id="availability-search" label="Rechercher un joueur" value={query} onChange={setQuery} />
      {searching && (
        <p aria-live="polite" className="py-2 text-xs text-slate-400">
          {shown.length === 0
            ? 'Aucun joueur trouvé'
            : `${shown.length} joueur${shown.length > 1 ? 's' : ''} sur ${rows.length}`}
        </p>
      )}
      <ul className="space-y-2">
        {shown.map(({ player, status }) => (
          <AvailabilityRow
            key={player.id}
            player={player}
            status={status}
            past={past}
            isMe={player.id === me.id}
            editable={canEditAvailability(match, player.id, me, earlyIds, week.now)}
            busy={busy}
            onChange={(value) => change(player.id, value)}
          />
        ))}
      </ul>
    </>
  )
}
