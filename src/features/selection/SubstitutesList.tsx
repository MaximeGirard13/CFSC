import { ArrowUp, ChevronDown, ChevronUp, X } from 'lucide-react'
import { Card, Avatar } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { moveSubstitute, promote, removePlayer } from '@/domain/selection'
import type { SelectionProps } from './types'

export function SubstitutesList({ draft, editable, apply }: SelectionProps) {
  const { roster } = useApp()
  const iconButton = 'rounded-lg p-2 text-slate-400 hover:bg-slate-700 disabled:opacity-30'

  return (
    <Card title={`Remplaçants (${draft.substitutes.length})`}>
      {draft.substitutes.length === 0 && <p className="text-sm text-slate-400">Personne en file d’attente.</p>}
      <ol className="space-y-2">
        {draft.substitutes.map((key, i) => (
          <li key={key} className="flex items-center gap-2 rounded-xl bg-slate-800 py-1 pr-1 pl-3 text-sm">
            <span className="w-4 shrink-0 text-center text-xs font-bold text-amber-400">{i + 1}</span>
            <Avatar {...roster.avatarInfo(key)} size="sm" />
            <span className="min-h-9 flex-1 content-center truncate font-semibold">{roster.nameOf(key)}</span>
            {editable && (
              <>
                <button type="button" className={iconButton} aria-label="Monter" disabled={i === 0}
                  onClick={() => apply((d) => moveSubstitute(d, key, -1))}>
                  <ChevronUp className="size-4" />
                </button>
                <button type="button" className={iconButton} aria-label="Descendre"
                  disabled={i === draft.substitutes.length - 1}
                  onClick={() => apply((d) => moveSubstitute(d, key, 1))}>
                  <ChevronDown className="size-4" />
                </button>
                <button type="button" className={iconButton} aria-label="Passer titulaire"
                  disabled={draft.starters.length >= 10} onClick={() => apply((d) => promote(d, key))}>
                  <ArrowUp className="size-4" />
                </button>
                <button type="button" className={iconButton} aria-label="Retirer"
                  onClick={() => apply((d) => removePlayer(d, key))}>
                  <X className="size-4" />
                </button>
              </>
            )}
          </li>
        ))}
      </ol>
    </Card>
  )
}
