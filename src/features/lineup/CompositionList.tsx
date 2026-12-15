import { EmptyState } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { teamsSignature, type PastLineup } from '@/domain/lineup'
import type { SlotKey } from '@/domain/selection'
import type { Composition, useCompositions } from '@/hooks/useCompositions'
import type { MatchRow } from '@/types/database.types'
import { CompositionCard } from './CompositionCard'

/** Compo archivée présentée comme une proposition du système : elle n'existe vraiment qu'au premier vote */
function replayComposition(match: MatchRow, past: PastLineup, timezone: string): Composition {
  return {
    id: `history:${past.historyId}`, match_id: match.id,
    // Même titre que la fonction suggest_past_compositions (migration 031)
    title: `Compo du ${new Intl.DateTimeFormat('fr-FR', { timeZone: timezone, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(past.playedAt))}`, author_player_id: null,
    team_turquoise: past.teams.turquoise, team_noire: past.teams.noire,
    signature: '', selection_signature: '', is_final: false, created_at: past.playedAt, voterIds: [],
  }
}

export function CompositionList({ match, starters, api, replays = [], playedBefore, locked, played }: {
  match: MatchRow; starters: SlotKey[]; api: ReturnType<typeof useCompositions>
  /** Compos déjà jouées pas encore proposées (seulement si le serveur n'a pas pu les ajouter) */
  replays?: PastLineup[]
  /** Dernier match joué avec chaque répartition, par signature */
  playedBefore?: Map<string, PastLineup>
  locked: boolean; played: boolean
}) {
  const { timezone } = useApp()
  const total = api.compositions.length + replays.length
  if (!total) return <EmptyState>Aucune compo proposée pour ce match.</EmptyState>
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">Compos proposées ({total})</h2>
      {api.compositions.map((composition) => (
        <CompositionCard key={composition.id} match={match} composition={composition}
          playedBefore={playedBefore?.get(teamsSignature({ turquoise: composition.team_turquoise, noire: composition.team_noire }))}
          starters={starters} api={api} locked={locked} played={played} />
      ))}
      {replays.map((past) => (
        <CompositionCard key={past.historyId} match={match} composition={replayComposition(match, past, timezone)}
          virtual playedBefore={past} starters={starters} api={api} locked={locked} played={played} />
      ))}
    </section>
  )
}
