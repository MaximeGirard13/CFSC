import { supabase, unwrap } from '@/lib/supabase'
import type { HistoryRow, MvpVoteRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

async function loadHistory(groupId: string) {
  const history: HistoryRow[] = await unwrap(
    supabase.from('composition_history').select('*').eq('group_id', groupId)
      .order('played_at', { ascending: false }),
  )
  const votes: MvpVoteRow[] = await unwrap(supabase.from('mvp_votes').select('*'))
  return { history, votes }
}

export function useHistory(groupId: string) {
  const query = useRealtimeQuery(`history:${groupId}`, () => loadHistory(groupId), [
    'composition_history', 'mvp_votes',
  ])
  return {
    ...query,
    history: query.data?.history ?? [],
    mvpVotes: query.data?.votes ?? [],
    setScore: async (id: string, turquoise: number | null, noire: number | null) => {
      await unwrap(
        supabase.from('composition_history')
          .update({ score_turquoise: turquoise, score_noire: noire }).eq('id', id),
      )
      await query.refresh()
    },
    voteMvp: async (matchId: string, voterId: string, votedId: string) => {
      await unwrap(
        supabase.from('mvp_votes')
          .upsert({ match_id: matchId, voter_player_id: voterId, voted_player_id: votedId }),
      )
      await query.refresh()
    },
  }
}
