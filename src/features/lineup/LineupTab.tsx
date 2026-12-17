import { RotateCcw } from 'lucide-react'
import { Button, EmptyState, Spinner } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { useEffect, useRef, useState } from 'react'
import { MAX_COMPOSITIONS_PER_MEMBER, pastLineupsFor, teamsSignature } from '@/domain/lineup'
import { MAX_STARTERS } from '@/domain/selection'
import { isLocked, isPlayed } from '@/domain/weeks'
import { useCompositions } from '@/hooks/useCompositions'
import { usePastLineups } from '@/hooks/usePastLineups'
import { useSelection } from '@/hooks/useSelection'
import type { MatchRow } from '@/types/database.types'
import { CompositionList } from './CompositionList'
import { LineupEditor } from './LineupEditor'

export default function LineupTab() {
  const { week } = useApp()
  if (!week.match) return <EmptyState>Aucun match cette semaine.</EmptyState>
  return <MatchLineups key={week.match.id} match={week.match} />
}

function MatchLineups({ match }: { match: MatchRow }) {
  const { me, group, week } = useApp()
  const selection = useSelection(match.id)
  const compositions = useCompositions(match.id, me.id)
  const archived = usePastLineups(group.id)
  const locked = isLocked(match, week.now)
  // Les compos s'ouvrent quand un admin verrouille les 10 (migration 065)
  const open = Boolean(selection.lockedAt)
  const starters = selection.published.starters
  const hasFinal = compositions.compositions.some((c) => c.is_final)
  const ready = !selection.loading && !compositions.loading

  // Compos déjà jouées avec les mêmes 10 (une par répartition, maillots inversés compris)
  const played = pastLineupsFor(archived, starters, [], match.id)
  const playedBefore = new Map(played.map((p) => [teamsSignature(p.teams), p]))
  const missing = locked || hasFinal ? [] : pastLineupsFor(archived, starters,
    compositions.compositions.map((c) => ({ turquoise: c.team_turquoise, noire: c.team_noire })), match.id)

  // Le serveur les ajoute au nom du système, une fois par liste des 10. Si la mise à jour de la base
  // (migration 031) n'est pas encore passée, on les montre quand même : voter les propose.
  const [failed, setFailed] = useState(false)
  // Liste des 10 pour laquelle le serveur a répondu : ce qui manque encore a été supprimé par un admin
  const [answered, setAnswered] = useState<string | null>(null)
  const asked = useRef(new Set<string>())
  const startersKey = [...starters].sort().join()
  const suggest = compositions.suggestPast
  useEffect(() => {
    if (!ready || !missing.length || asked.current.has(startersKey)) return
    asked.current.add(startersKey)
    suggest().then(() => setAnswered(startersKey), () => setFailed(true))
  }, [ready, missing.length, startersKey, suggest])

  if (!ready) return <Spinner />
  const mine = compositions.compositions.filter((c) => c.author_player_id === me.id).length
  const replays = failed ? missing : []
  const deleted = !failed && answered === startersKey ? missing : []
  const remaining = me.is_admin ? null : Math.max(0, MAX_COMPOSITIONS_PER_MEMBER - mine)

  return (
    <>
      {!locked && hasFinal && (
        <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
          La compo définitive est choisie : les votes et les nouvelles propositions sont fermés.
          {me.is_admin && ' Tu peux l’annuler pour les rouvrir.'}
        </p>
      )}
      {!locked && !hasFinal && open && (
        <LineupEditor key={starters.join()} starters={starters} remaining={remaining}
          onPropose={compositions.propose}
          onVote={(id) => compositions.toggleVote(compositions.compositions.find((c) => c.id === id)!)}
          existing={compositions.compositions.map((c) => ({
            id: c.id, title: c.title, teams: { turquoise: c.team_turquoise, noire: c.team_noire }, voterIds: c.voterIds,
          }))} />
      )}
      {!locked && !open && (
        <EmptyState>
          {starters.length < MAX_STARTERS
            ? `Les compos s’ouvrent quand les 10 sont complets et verrouillés (${starters.length}/10 pour l’instant).`
            : 'Les compos s’ouvrent quand un admin verrouille les 10.'}
          {me.is_admin && ' Le cadenas est dans l’onglet Les 10.'}
        </EmptyState>
      )}
      {me.is_admin && deleted.length > 0 && (
        <RestorePast count={deleted.length} onRestore={compositions.restorePast} />
      )}
      <CompositionList match={match} starters={starters} api={compositions} replays={replays} playedBefore={playedBefore}
        locked={locked} open={open} played={isPlayed(match, week.now)}
        archived={archived.some((a) => a.match_id === match.id)} />
    </>
  )
}

/** Petit bouton admin : recrée les compos du système supprimées pour ces 10 */
function RestorePast({ count, onRestore }: { count: number; onRestore: () => Promise<number> }) {
  const { busy, run } = useAction()
  return (
    <div className="flex justify-end">
      <Button small variant="ghost" disabled={busy}
        onClick={() => void run(onRestore, count > 1 ? 'Compos du système réaffichées' : 'Compo du système réaffichée')}>
        <RotateCcw className="size-4" />
        Réafficher {count > 1 ? `les ${count} compos déjà jouées` : 'la compo déjà jouée'}
      </Button>
    </div>
  )
}
