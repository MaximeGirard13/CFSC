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

export function CompositionList({ match, starters, api, replays = [], playedBefore, locked, open = true, played, archived = false }: {
  match: MatchRow; starters: SlotKey[]; api: ReturnType<typeof useCompositions>
  /** Compos déjà jouées pas encore proposées (seulement si le serveur n'a pas pu les ajouter) */
  replays?: PastLineup[]
  /** Dernier match joué avec chaque répartition, par signature */
  playedBefore?: Map<string, PastLineup>
  locked: boolean; played: boolean
  /** Match déjà dans l'Historique */
  archived?: boolean
  /** Les 10 verrouillés : votes et compo définitive possibles (migration 065) */
  open?: boolean
}) {
  const { timezone } = useApp()
  const total = api.compositions.length + replays.length
  if (!total) return <EmptyState>Aucune compo proposée pour ce match.</EmptyState>
  const card = (composition: Composition) => (
    <CompositionCard key={composition.id} match={match} composition={composition}
      playedBefore={playedBefore?.get(teamsSignature({ turquoise: composition.team_turquoise, noire: composition.team_noire }))}
      starters={starters} api={api} locked={locked} open={open} played={played} archived={archived} />
  )
  // La compo définitive passe en tête, séparée des autres propositions
  const final = api.compositions.find((c) => c.is_final)
  const others = api.compositions.filter((c) => c !== final)
  return (
    <section className="space-y-3">
      {final && card(final)}
      {(others.length > 0 || replays.length > 0) && (
        <h2 className={`text-base font-bold ${final ? 'pt-2 text-slate-400' : ''}`}>
          {final ? 'Autres compos proposées' : 'Compos proposées'} ({total - (final ? 1 : 0)})
        </h2>
      )}
      {others.map(card)}
      {replays.map((past) => (
        <CompositionCard key={past.historyId} match={match} composition={replayComposition(match, past, timezone)}
          virtual playedBefore={past} starters={starters} api={api} locked={locked} open={open} played={played} />
      ))}
    </section>
  )
}
