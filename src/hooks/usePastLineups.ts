import { supabase, unwrap } from '@/lib/supabase'
import type { HistoryRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export type ArchivedLineupRow = Pick<HistoryRow,
  'id' | 'match_id' | 'played_at' | 'turquoise' | 'noire' | 'score_turquoise' | 'score_noire'>

/** Compos archivées du groupe, pour reproposer celles jouées avec les mêmes 10 */
export function usePastLineups(groupId: string) {
  const query = useRealtimeQuery(`past-lineups:${groupId}`, async (): Promise<ArchivedLineupRow[]> =>
    unwrap(supabase.from('composition_history')
      .select('id, match_id, played_at, turquoise, noire, score_turquoise, score_noire')
      .eq('group_id', groupId)), ['composition_history'])
  // Sans attente ni erreur affichée : ces suggestions arrivent dès qu'elles sont chargées
  return query.data ?? []
}
