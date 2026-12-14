import { supabase, unwrap } from '@/lib/supabase'
import type { HistoryRow, MatchVideoRow, MvpVoteRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

async function loadHistory(groupId: string) {
  const history: HistoryRow[] = await unwrap(
    supabase.from('composition_history').select('*').eq('group_id', groupId)
      .order('played_at', { ascending: false }),
  )
  const votes: MvpVoteRow[] = await unwrap(supabase.from('mvp_votes').select('*'))
  const videos: MatchVideoRow[] = await unwrap(
    supabase.from('match_videos').select('*').order('position').order('created_at'),
  )
  return { history, votes, videos }
}

export function useHistory(groupId: string) {
  const query = useRealtimeQuery(`history:${groupId}`, () => loadHistory(groupId), [
    'composition_history', 'mvp_votes', 'match_videos',
  ])
  return {
    ...query,
    history: query.data?.history ?? [],
    mvpVotes: query.data?.votes ?? [],
    videos: query.data?.videos ?? [],
    addVideo: async (matchId: string, label: string, url: string, position: number) => {
      await unwrap(supabase.from('match_videos').insert({ match_id: matchId, label, url, position }))
      await query.refresh()
    },
    removeVideo: async (id: string) => {
      await unwrap(supabase.from('match_videos').delete().eq('id', id))
      await query.refresh()
    },
    setScore: async (id: string, turquoise: number | null, noire: number | null) => {
      await unwrap(
        supabase.from('composition_history')
          .update({ score_turquoise: turquoise, score_noire: noire }).eq('id', id),
      )
      await query.refresh()
    },
    setTeams: async (id: string, teams: { turquoise: string[]; noire: string[] }) => {
      await unwrap(
        supabase.rpc('update_history_teams', {
          p_history_id: id, p_turquoise: teams.turquoise, p_noire: teams.noire,
        }),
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
