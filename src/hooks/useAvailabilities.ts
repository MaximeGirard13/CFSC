import { useMemo } from 'react'
import { supabase, unwrap } from '@/lib/supabase'
import type { AvailabilityRow, AvailabilityStatus, MatchAbsenceRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export function useAvailabilities(matchId: string | undefined) {
  const query = useRealtimeQuery<AvailabilityRow[]>(
    matchId ? `availabilities:${matchId}` : null,
    () => unwrap(supabase.from('availabilities').select('*').eq('match_id', matchId!)),
    ['availabilities'],
  )
  const byPlayer = useMemo(
    () => new Map((query.data ?? []).map((a) => [a.player_id, a.status])),
    [query.data],
  )
  // Blessés / absents notés pour ce match (migration 067) : lisibles par les admins seulement
  const absencesQuery = useRealtimeQuery<MatchAbsenceRow[]>(
    matchId ? `match_absences:${matchId}` : null,
    async () => (await supabase.from('match_absences').select('*').eq('match_id', matchId!)).data ?? [],
    ['match_absences'],
  )
  const recorded = useMemo(() => {
    const rows = absencesQuery.data ?? []
    return rows.length ? new Map(rows.map((a) => [a.player_id, a.reason])) : null
  }, [absencesQuery.data])
  /** Absence notée pour ce match, undefined si le match n'en a pas (à venir, ancien, non admin) */
  const recordedAbsence = (playerId: string) => (recorded ? recorded.get(playerId) ?? null : undefined)

  const setStatus = async (playerId: string, status: AvailabilityStatus | null) => {
    if (!matchId) return
    if (status === null) {
      await unwrap(supabase.from('availabilities').delete().match({ match_id: matchId, player_id: playerId }))
    } else {
      await unwrap(
        supabase.from('availabilities')
          .upsert({ match_id: matchId, player_id: playerId, status, updated_at: new Date().toISOString() }),
      )
    }
    await query.refresh()
  }

  return { ...query, byPlayer, recordedAbsence, setStatus }
}
