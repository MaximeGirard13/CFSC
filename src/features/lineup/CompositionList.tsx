import { EmptyState } from '@/components/ui/basics'
import type { SlotKey } from '@/domain/selection'
import type { useCompositions } from '@/hooks/useCompositions'
import type { MatchRow } from '@/types/database.types'
import { CompositionCard } from './CompositionCard'

export function CompositionList({ match, starters, api, locked, played }: {
  match: MatchRow; starters: SlotKey[]; api: ReturnType<typeof useCompositions>
  locked: boolean; played: boolean
}) {
  if (!api.compositions.length) return <EmptyState>Aucune compo proposée pour ce match.</EmptyState>
  return (
    <section className="space-y-3">
      <h2 className="text-base font-bold">Compos proposées ({api.compositions.length})</h2>
      {api.compositions.map((composition) => (
        <CompositionCard key={composition.id} match={match} composition={composition}
          starters={starters} api={api} locked={locked} played={played} />
      ))}
    </section>
  )
}
