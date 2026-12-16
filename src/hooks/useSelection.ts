import { useMemo } from 'react'
import { emptyDraft, fromEntries, toEntries, type Draft } from '@/domain/selection'
import { supabase, unwrap } from '@/lib/supabase'
import type { SelectionDraftRow, SelectionEntryRow, SelectionRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

async function loadSelection(matchId: string) {
  const [selections, drafts]: [SelectionRow[], SelectionDraftRow[]] = await Promise.all([
    unwrap(supabase.from('weekly_selections').select('*').eq('match_id', matchId)),
    // Vide pour les membres : seuls les admins voient le brouillon
    unwrap(supabase.from('selection_drafts').select('*').eq('match_id', matchId)),
  ])
  const selection = selections[0]
  const entries: SelectionEntryRow[] = selection
    ? await unwrap(supabase.from('selection_entries').select('*').eq('selection_id', selection.id))
    : []
  return { selection, entries, draft: drafts[0] }
}

/** Sélection publiée d'un match, et brouillon enregistré (admins) */
export function useSelection(matchId: string | undefined) {
  const query = useRealtimeQuery(
    matchId ? `selection:${matchId}` : null,
    () => loadSelection(matchId!),
    ['weekly_selections', 'selection_entries', 'selection_drafts'],
  )
  const published = useMemo(
    () => (query.data ? fromEntries(query.data.entries) : emptyDraft),
    [query.data],
  )
  const saved = useMemo(
    () => (query.data?.draft ? fromEntries(query.data.draft.entries) : null),
    [query.data],
  )

  const run = async (request: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
    await unwrap(request)
    await query.refresh()
  }
  /** `lock` : publier et verrouiller en une fois, les compos s'ouvrent (migration 065) */
  const publish = (draft: Draft, lock = false) =>
    run(supabase.rpc('publish_selection', {
      p_match_id: matchId!, p_entries: toEntries(draft), ...(lock ? { p_lock: true } : {}),
    }))
  const saveDraft = (draft: Draft) =>
    run(supabase.rpc('save_selection_draft', { p_match_id: matchId!, p_entries: toEntries(draft) }))
  const discardDraft = () => run(supabase.rpc('discard_selection_draft', { p_match_id: matchId! }))
  const setLocked = (locked: boolean) =>
    run(supabase.rpc('set_selection_lock', { p_match_id: matchId!, p_locked: locked }))

  return {
    ...query,
    published,
    publishedAt: query.data?.selection?.published_at,
    /** Avant la migration 050, la colonne n'existe pas : jamais verrouillé */
    lockedAt: query.data?.selection?.locked_at ?? null,
    saved,
    savedAt: query.data?.draft?.updated_at,
    publish,
    saveDraft,
    discardDraft,
    setLocked,
  }
}
