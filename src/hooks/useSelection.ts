import { useMemo } from 'react'
import { emptyDraft, fromEntries, toEntries, type Draft } from '@/domain/selection'
import { supabase, unwrap } from '@/lib/supabase'
import type { SelectionEntryRow, SelectionRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

async function loadSelection(matchId: string) {
  const selections: SelectionRow[] = await unwrap(
    supabase.from('weekly_selections').select('*').eq('match_id', matchId),
  )
  const selection = selections[0]
  const entries: SelectionEntryRow[] = selection
    ? await unwrap(supabase.from('selection_entries').select('*').eq('selection_id', selection.id))
    : []
  return { selection, entries }
}

/** Sélection publiée d'un match */
export function useSelection(matchId: string | undefined) {
  const query = useRealtimeQuery(
    matchId ? `selection:${matchId}` : null,
    () => loadSelection(matchId!),
    ['weekly_selections', 'selection_entries'],
  )
  const published = useMemo(
    () => (query.data ? fromEntries(query.data.entries) : emptyDraft),
    [query.data],
  )

  const publish = async (draft: Draft) => {
    if (!matchId) return
    await unwrap(supabase.rpc('publish_selection', { p_match_id: matchId, p_entries: toEntries(draft) }))
    await query.refresh()
  }

  return { ...query, published, publishedAt: query.data?.selection?.published_at, publish }
}
