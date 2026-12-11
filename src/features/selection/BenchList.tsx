import { Button, Card, Photo } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { addPlayer, addSubstitute } from '@/domain/selection'
import { StatusBadge } from '@/features/group/StatusBadge'
import { displayName } from '@/hooks/usePlayers'
import type { DirectoryRow } from '@/types/database.types'
import type { SelectionProps } from './types'

/** Joueurs hors sélection : disponibles non retenus, absents, et (pour l'admin) les autres */
export function BenchList({ draft, editable, apply, statusOf, past }: SelectionProps & { past: boolean }) {
  const { roster } = useApp()
  const selected = new Set([...draft.starters, ...draft.substitutes])
  const outside = roster.players.filter((p) => !selected.has(p.id))
  const isAbsent = (p: DirectoryRow) => ['injured', 'long_absent'].includes(statusOf(p.id))

  const sections = [
    { title: 'Copains disponibles non retenus', players: outside.filter((p) => statusOf(p.id) === 'available'), canAdd: true },
    ...(editable
      ? [{ title: 'Sans statut ou indisponibles', players: outside.filter((p) => ['none', 'unavailable'].includes(statusOf(p.id))), canAdd: true }]
      : []),
    { title: 'Absents / Blessés', players: roster.players.filter(isAbsent), canAdd: false },
  ]

  return (
    <>
      {sections.filter((s) => s.players.length > 0).map((section) => (
        <Card key={section.title} title={`${section.title} (${section.players.length})`}>
          <ul className="space-y-2">
            {section.players.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                <Photo src={roster.avatarOf(p.id)} />
                <span className="min-w-0 flex-1 truncate font-medium">{displayName(p)}</span>
                <StatusBadge status={statusOf(p.id)} past={past} />
                {editable && section.canAdd && (
                  <>
                    {draft.starters.length < 10 && (
                      <Button small onClick={() => apply((d) => addPlayer(d, p.id))}
                        aria-label="Ajouter aux 10" title="Ajouter aux 10">+</Button>
                    )}
                    <Button small variant="secondary" onClick={() => apply((d) => addSubstitute(d, p.id))}>
                      + Remp.
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </>
  )
}
