import { EmptyState, Spinner } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { canEditAvailability, countStatuses, effectiveStatus, reminderTargets } from '@/domain/availability'
import { isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import type { AvailabilityStatus } from '@/types/database.types'
import { AvailabilityReminder } from './AvailabilityReminder'
import { AvailabilityRow } from './AvailabilityRow'
import { CancelledMatches } from './CancelledMatches'
import { CancelMatchButton } from './CancelMatchButton'
import { OpeningBanner } from './OpeningBanner'
import { StatusCounters } from './StatusCounters'

export function AvailabilityTab() {
  const { me, roster, week, timezone } = useApp()
  const match = week.match
  const availabilities = useAvailabilities(match?.id)
  const { busy, run } = useAction()

  if (!match) {
    return (
      <>
        <CancelledMatches />
        <EmptyState>Aucun match cette semaine.</EmptyState>
      </>
    )
  }
  if (availabilities.loading) return <Spinner />

  const day = localParts(match.scheduled_at, timezone).day
  const past = isLocked(match, week.now)
  const earlyIds = week.earlyIds(match.id)
  const rows = roster.players.map((player) => ({
    player,
    status: effectiveStatus(player, availabilities.byPlayer.get(player.id), day),
  }))
  // Ma ligne en premier
  rows.sort((a, b) => Number(b.player.id === me.id) - Number(a.player.id === me.id))

  // Rappel des dispos : admins, match à venir dont les dispos sont ouvertes (à tous ou à la Sélection)
  const canRemind = me.is_admin && !past && !match.cancelled_at &&
    (match.availability_mode !== 'default' || week.now >= new Date(match.availability_opens_at ?? match.scheduled_at))

  const change = (playerId: string, status: AvailabilityStatus | null) =>
    void run(() => availabilities.setStatus(playerId, status))

  return (
    <>
      <CancelledMatches />
      <OpeningBanner match={match} />
      {canRemind && (
        <AvailabilityReminder match={match} targets={reminderTargets(match, rows, me.id, earlyIds, week.now)} />
      )}
      <StatusCounters counts={countStatuses(rows.map((r) => r.status))} past={past} />
      <ul className="space-y-2">
        {rows.map(({ player, status }) => (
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
      <CancelMatchButton match={match} />
    </>
  )
}
