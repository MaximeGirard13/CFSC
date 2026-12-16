import type { ReactNode } from 'react'
import { ArrowDown, Lock, X } from 'lucide-react'
import { Badge, Card, Avatar } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { demote, isGuest, MAX_STARTERS, removePlayer } from '@/domain/selection'
import type { SelectionProps } from './types'

/**
 * `notice` : cadenas, en haut de la carte, au-dessus de la grille.
 * `actions` : encart de publication de l'admin, affiché au bas de la carte, sous la grille.
 */
export function StartersGrid({ draft, editable, apply, statusOf, locked, notice, actions }: SelectionProps & {
  locked?: boolean; notice?: ReactNode; actions?: ReactNode
}) {
  const { me, roster } = useApp()
  const slots = Array.from({ length: MAX_STARTERS }, (_, i) => draft.starters[i])
  const iconButton = 'rounded-lg p-1 text-slate-400 hover:bg-slate-700'

  return (
    <Card title="Les 10" action={
      <span className="flex items-center gap-2">
        {locked && <Lock className="size-4 text-amber-300" aria-label="Verrouillés" />}
        <Badge tone={draft.starters.length === 10 ? 'emerald' : 'amber'}>{draft.starters.length}/10</Badge>
      </span>
    }>
      {notice}
      <ol className="grid auto-rows-fr grid-cols-2 gap-2">
        {slots.map((key, i) => (
          <li key={key ?? `empty-${i}`} className={`flex min-h-14 items-center gap-1.5 rounded-xl px-2 py-1.5 text-sm ${
            key ? 'bg-slate-800' : 'border border-dashed border-slate-700 text-slate-500'
          } ${key === me.id ? 'ring-2 ring-emerald-500' : ''}`}>
            <span className="w-4 shrink-0 text-center text-xs font-bold text-slate-500">{i + 1}</span>
            {key && <Avatar {...roster.avatarInfo(key)} size="sm" />}
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 leading-tight font-semibold">{key ? roster.nameOf(key) : 'Libre'}</span>
              {key && !isGuest(key) && statusOf(key) === 'unavailable' && (
                <span className="block text-xs text-rose-400">Indisponible</span>
              )}
            </span>
            {editable && key && (
              <span className="flex shrink-0">
                {!isGuest(key) && (
                  <button type="button" className={iconButton} aria-label="Mettre remplaçant"
                    onClick={() => apply((d) => demote(d, key))}>
                    <ArrowDown className="size-4" />
                  </button>
                )}
                <button type="button" className={iconButton} aria-label="Retirer"
                  onClick={() => apply((d) => removePlayer(d, key))}>
                  <X className="size-4" />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {actions}
    </Card>
  )
}
