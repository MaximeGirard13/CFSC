import { useMemo } from 'react'
import { supabase, unwrap } from '@/lib/supabase'
import type { AvailabilityRow, AvailabilityStatus } from '@/types/database.types'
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

  return { ...query, byPlayer, setStatus }
}
