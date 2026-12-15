import { supabase, unwrap } from '@/lib/supabase'
import type { Teams } from '@/domain/lineup'
import type { CompositionRow, VoteRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export type Composition = CompositionRow & { voterIds: string[] }

async function loadCompositions(matchId: string): Promise<Composition[]> {
  const rows: CompositionRow[] = await unwrap(
    supabase.from('compositions').select('*').eq('match_id', matchId).order('created_at'),
  )
  const votes: VoteRow[] = rows.length
    ? await unwrap(supabase.from('composition_votes').select('*').in('composition_id', rows.map((c) => c.id)))
    : []
  return rows
    .map((c) => ({ ...c, voterIds: votes.filter((v) => v.composition_id === c.id).map((v) => v.player_id) }))
    .sort((a, b) => Number(b.is_final) - Number(a.is_final) || b.voterIds.length - a.voterIds.length)
}

export function useCompositions(matchId: string | undefined, playerId: string) {
  const query = useRealtimeQuery(
    matchId ? `compositions:${matchId}` : null,
    () => loadCompositions(matchId!),
    ['compositions', 'composition_votes'],
  )
  const then = async <T,>(action: PromiseLike<T>) => {
    const result = await action
    await query.refresh()
    return result
  }

  return {
    ...query,
    compositions: query.data ?? [],
    propose: (teams: Teams, title: string) =>
      then(unwrap(supabase.rpc('propose_composition', {
        p_match_id: matchId!, p_turquoise: teams.turquoise, p_noire: teams.noire,
        p_title: title.trim() || null,
      }))),
    /** Ajoute les compos déjà jouées avec les mêmes 10, au nom du système (une fois par liste des 10) */
    suggestPast: () => then(unwrap(supabase.rpc('suggest_past_compositions', { p_match_id: matchId! }))),
    /** Admin : recrée les compos du système supprimées (migration 032) */
    restorePast: () => then(unwrap(supabase.rpc('suggest_past_compositions', { p_match_id: matchId!, p_force: true }))),
    toggleVote: (c: Composition) =>
      then(unwrap(
        c.voterIds.includes(playerId)
          ? supabase.from('composition_votes').delete().match({ composition_id: c.id, player_id: playerId })
          : supabase.from('composition_votes').insert({ composition_id: c.id, player_id: playerId }),
      )),
    setFinal: (id: string) => then(unwrap(supabase.rpc('set_final_composition', { p_composition_id: id }))),
    /** Admin : Turquoises et Noirs échangent leurs maillots sur la compo définitive (migration 034) */
    invertFinal: (id: string) => then(unwrap(supabase.rpc('invert_final_composition', { p_composition_id: id }))),
    unsetFinal: (id: string) => then(unwrap(supabase.rpc('unset_final_composition', { p_composition_id: id }))),
    archive: (id: string, turquoise: number | null, noire: number | null) =>
      then(unwrap(supabase.rpc('archive_composition', {
        p_composition_id: id, p_score_turquoise: turquoise, p_score_noire: noire,
      }))),
    remove: (id: string) => then(unwrap(supabase.from('compositions').delete().eq('id', id))),
  }
}
