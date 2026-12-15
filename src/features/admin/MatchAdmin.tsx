import { CalendarPlus } from 'lucide-react'
import { Button, EmptyState } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { nextMatchSlot } from '@/domain/matchSlots'
import { formatShortDate, formatTime, isLocked, toInstant, weekBounds } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import { AvailabilitySettings } from './AvailabilitySettings'
import { CancelledMatches } from './CancelledMatches'
import { MvpMatchSetting } from './MvpMatchSetting'
import { RescheduleForm } from './RescheduleForm'
import { ResetUpcomingWeeks } from './ResetUpcomingWeeks'

export function MatchAdmin() {
  const { group, week, timezone } = useApp()
  const { busy, run } = useAction()
  const { match, weekMatches, weekKey, now } = week
  const kickoff = group.default_kickoff.slice(0, 5)
  const lastSlot = toInstant(weekBounds(weekKey).sunday, kickoff, timezone)
  const canAdd = weekMatches.length < group.max_matches_per_week && new Date(lastSlot) > now

  const slot = nextMatchSlot(group, weekKey, weekMatches, now, timezone)
  // Prend les valeurs par défaut du match 1, 2 ou 3 (Réglages)
  const addMatch = () =>
    run(async () => {
      // Sans la migration 039, la colonne slot n'existe pas encore : on ne l'envoie pas
      const { slot: rank, ...rest } = slot
      const withSlot = 'slot' in (week.matches?.[0] ?? {}) ? { slot: rank } : {}
      await unwrap(supabase.from('matches').insert({ group_id: group.id, week_key: weekKey, ...rest, ...withSlot }))
      await week.refresh()
    }, 'Match ajouté')

  return (
    <>
      <p className="text-sm text-slate-400">
        Semaine et match choisis dans le bandeau du haut. Maximum {group.max_matches_per_week} match(s) par semaine (modifiable dans Réglages). Un match ajouté prend les valeurs par défaut de son rang, puis se décale si besoin dans « Date et heure du match ».
      </p>
      {!match && <EmptyState>Aucun match cette semaine.</EmptyState>}
      {match && isLocked(match, now) && (
        <EmptyState>Ce match a commencé ou est passé : date et heure sont verrouillées.</EmptyState>
      )}
      {match && !isLocked(match, now) && (
        <RescheduleForm key={`r-${match.id}-${match.scheduled_at}`} match={match} />
      )}
      {/* Matchs annulés : « Date et heure du match » avec le bouton Rétablir */}
      <CancelledMatches />
      {match && !isLocked(match, now) && (
        <>
          <AvailabilitySettings key={`a-${match.id}`} match={match} />
          {/* Sans la migration 040, la colonne mvp_vote n'existe pas encore */}
          {'mvp_vote' in match && <MvpMatchSetting key={`v-${match.id}-${String(match.mvp_vote)}`} match={match} />}
        </>
      )}
      {canAdd && (
        <Button variant="secondary" className="w-full" disabled={busy} onClick={addMatch}>
          <CalendarPlus className="size-4" />
          Ajouter le match {slot.slot} cette semaine ({formatShortDate(slot.scheduled_at, timezone)} à {formatTime(slot.scheduled_at, timezone)})
        </Button>
      )}
      <ResetUpcomingWeeks />
    </>
  )
}
