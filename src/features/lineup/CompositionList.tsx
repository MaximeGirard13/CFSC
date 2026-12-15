import { EmptyState } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import type { PastLineup } from '@/domain/lineup'
import type { SlotKey } from '@/domain/selection'
import { formatShortDate } from '@/domain/weeks'
import type { Composition, useCompositions } from '@/hooks/useCompositions'
import type { MatchRow } from '@/types/database.types'
import { CompositionCard } from './CompositionCard'

/** Compo archivée présentée comme une proposition : elle n'existe vraiment qu'au premier vote */
function replayComposition(match: MatchRow, past: PastLineup, timezone: string): Composition {
  return {
    id: `history:${past.historyId}`, match_id: match.id,
    title: `Compo du ${formatShortDate(past.playedAt, timezone)}`, author_player_id: null,
    team_turquoise: past.teams.turquoise, team_noire: past.teams.noire,
    signature: '', selection_signature: '', is_final: false, created_at: past.playedAt, voterIds: [],
  }
}

export function CompositionList({ match, starters, api, replays = [], locked, played }: {
  match: MatchRow; starters: SlotKey[]; api: ReturnType<typeof useCompositions>
  replays?: PastLineup[]; locked: boolean; played: boolean
}) {
  const { timezone } = useApp()
  const total = api.compositions.length + replays.length
  if (!total) return <EmptyState>Aucune compo proposée pour ce match.</EmptyState>
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">Compos proposées ({total})</h2>
      {api.compositions.map((composition) => (
        <CompositionCard key={composition.id} match={match} composition={composition}
          starters={starters} api={api} locked={locked} played={played} />
      ))}
      {replays.map((past) => (
        <CompositionCard key={past.historyId} match={match} composition={replayComposition(match, past, timezone)}
          replay={past} starters={starters} api={api} locked={locked} played={played} />
      ))}
    </section>
  )
}
