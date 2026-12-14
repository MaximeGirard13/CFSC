import { CalendarPlus } from 'lucide-react'
import { Button, EmptyState } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { addDays, isLocked, toInstant, weekBounds } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import { AvailabilitySettings } from './AvailabilitySettings'
import { CancelledMatches } from './CancelledMatches'
import { RescheduleForm } from './RescheduleForm'
import { ResetUpcomingWeeks } from './ResetUpcomingWeeks'

export function MatchAdmin() {
  const { group, week, timezone } = useApp()
  const { busy, run } = useAction()
  const { match, weekMatches, weekKey, now } = week
  const kickoff = group.default_kickoff.slice(0, 5)
  const lastSlot = toInstant(weekBounds(weekKey).sunday, kickoff, timezone)
  const canAdd = weekMatches.length < group.max_matches_per_week && new Date(lastSlot) > now

  const addMatch = () =>
    run(async () => {
      // Premier jour libre à venir, à partir du jour habituel
      const { monday } = weekBounds(weekKey)
      const days = Array.from({ length: 7 }, (_, i) => addDays(monday, (group.match_weekday - 1 + i) % 7))
      const taken = new Set(weekMatches.map((m) => m.scheduled_at))
      const instant = days
        .map((day) => toInstant(day, kickoff, timezone))
        .find((at) => new Date(at) > now && !taken.has(new Date(at).toISOString())) ?? lastSlot
      await unwrap(supabase.from('matches').insert({
        group_id: group.id, week_key: weekKey, scheduled_at: instant, duration_min: group.match_duration_min,
      }))
      await week.refresh()
    }, 'Match ajouté')

  return (
    <>
      <p className="text-sm text-slate-400">
        Semaine et match choisis dans le bandeau du haut. Maximum {group.max_matches_per_week} match(s) par semaine.
      </p>
      {!match && <EmptyState>Aucun match cette semaine.</EmptyState>}
      {match && isLocked(match, now) && (
        <EmptyState>Ce match a commencé ou est passé : date et heure sont verrouillées.</EmptyState>
      )}
      {match && !isLocked(match, now) && (
        <>
          <RescheduleForm key={`r-${match.id}-${match.scheduled_at}`} match={match} />
          <AvailabilitySettings key={`a-${match.id}`} match={match} />
        </>
      )}
      <CancelledMatches />
      {canAdd && (
        <Button variant="secondary" className="w-full" disabled={busy} onClick={addMatch}>
          <CalendarPlus className="size-4" /> Ajouter un match cette semaine
        </Button>
      )}
      <ResetUpcomingWeeks />
    </>
  )
}
