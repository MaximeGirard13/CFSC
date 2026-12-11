import { Mail, Pencil, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, Badge, Button, Card } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { effectiveStatus } from '@/domain/availability'
import { playerStats } from '@/domain/stats'
import { formatShortDate, isLocked, localParts } from '@/domain/weeks'
import { useAvailabilities } from '@/hooks/useAvailabilities'
import { useHistory } from '@/hooks/useHistory'
import { displayName } from '@/hooks/usePlayers'
import { MemberEditor } from './MemberEditor'
import { StatusBadge } from './StatusBadge'

export function MemberList() {
  const { me, group, roster, week, timezone } = useApp()
  // Même match que l'onglet Dispos : celui de la semaine sélectionnée
  const next = week.match
  const { byPlayer } = useAvailabilities(next?.id)
  const { history } = useHistory(group.id)
  const stats = useMemo(() => playerStats(history), [history])
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const nextDay = next && localParts(next.scheduled_at, timezone).day
  const past = next ? isLocked(next, week.now) : false

  return (
    <Card
      title={`Membres (${roster.players.length})`}
      subtitle={next ? `Dispos du ${formatShortDate(next.scheduled_at, timezone)}` : 'Aucun match cette semaine'}
      action={me.is_admin && (
        <Button small variant="secondary" onClick={() => setEditing('new')}>
          <UserPlus className="size-4" /> Ajouter
        </Button>
      )}
    >
      <ul className="divide-y divide-slate-800">
        {roster.players.map((p) => {
          const s = stats.get(p.id)
          return (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <Avatar name={displayName(p)} src={roster.avatarOf(p.id)} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1 text-sm font-semibold">
                  {p.first_name}{p.last_name && ` ${p.last_name}`}
                  {p.nickname && <span className="text-slate-400">« {p.nickname} »</span>}
                  {p.is_admin && <Badge tone="cyan">ADMIN</Badge>}
                </p>
                <p className="text-xs text-slate-400">
                  {p.position}
                  {s && ` · ${s.played} match${s.played > 1 ? 's' : ''}, ${s.wins} victoire${s.wins > 1 ? 's' : ''}`}
                </p>
                {p.email && p.id !== me.id && (
                  <a href={`mailto:${p.email}`} className="flex items-center gap-1 truncate text-xs text-cyan-300">
                    <Mail className="size-3" /> {p.email}
                  </a>
                )}
              </div>
              {next && nextDay && <StatusBadge past={past} status={effectiveStatus(p, byPlayer.get(p.id), nextDay)} />}
              {me.is_admin && (
                <button type="button" aria-label={`Modifier ${displayName(p)}`} onClick={() => setEditing(p.id)}
                  className="rounded-full p-2 text-slate-400 hover:bg-slate-800">
                  <Pencil className="size-4" />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {editing && <MemberEditor playerId={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  )
}
