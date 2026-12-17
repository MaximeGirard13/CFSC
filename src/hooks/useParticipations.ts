import { useMemo } from 'react'
import type { AbsenceReason } from '@/domain/participation'
import { fromEntries, type Draft } from '@/domain/selection'
import { supabase, unwrap } from '@/lib/supabase'
import type {
  AvailabilityRow, AvailabilityStatus, HistoryRow, MatchAbsenceRow, SelectionEntryRow, SelectionRow,
} from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

async function loadParticipations(groupId: string, matchIds: string[]) {
  const [history, availabilities, selections] = await Promise.all([
    unwrap(supabase.from('composition_history').select('*').eq('group_id', groupId)) as Promise<HistoryRow[]>,
    unwrap(supabase.from('availabilities').select('*').in('match_id', matchIds)) as Promise<AvailabilityRow[]>,
    unwrap(supabase.from('weekly_selections').select('*').in('match_id', matchIds)) as Promise<SelectionRow[]>,
  ])
  const entries: SelectionEntryRow[] = selections.length
    ? await unwrap(supabase.from('selection_entries').select('*').in('selection_id', selections.map((s) => s.id)))
    : []
  // Avant la migration 067, la table n'existe pas : seules les absences en cours sont connues
  const { data: absences } = await supabase.from('match_absences').select('*').in('match_id', matchIds)
  return { history, availabilities, selections, entries, absences: (absences ?? []) as MatchAbsenceRow[] }
}

/** Données du tableau des participations : historique, Les 10 publiés, dispos et absences par match */
export function useParticipations(groupId: string, matchIds: string[]) {
  const ids = matchIds.join(',')
  const query = useRealtimeQuery(
    matchIds.length ? `participations:${groupId}:${ids}` : null,
    () => loadParticipations(groupId, ids.split(',')),
    ['composition_history', 'availabilities', 'weekly_selections', 'selection_entries'],
  )
  const data = query.data
  const maps = useMemo(() => {
    const selections = new Map<string, Draft>()
    for (const s of data?.selections ?? []) {
      selections.set(s.match_id, fromEntries((data?.entries ?? []).filter((e) => e.selection_id === s.id)))
    }
    const availabilities = new Map<string, Map<string, AvailabilityStatus>>()
    for (const a of data?.availabilities ?? []) {
      if (!availabilities.has(a.match_id)) availabilities.set(a.match_id, new Map())
      availabilities.get(a.match_id)!.set(a.player_id, a.status)
    }
    const absences = new Map<string, Map<string, AbsenceReason>>()
    for (const a of data?.absences ?? []) {
      if (!absences.has(a.match_id)) absences.set(a.match_id, new Map())
      absences.get(a.match_id)!.set(a.player_id, a.reason)
    }
    return { history: data?.history ?? [], selections, availabilities, absences }
  }, [data])
  return { ...query, ...maps }
}
