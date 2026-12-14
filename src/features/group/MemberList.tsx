import { Mail, Pencil, Search, UserPlus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, Badge, Button, Card } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { effectiveStatus } from '@/domain/availability'
import { matchesSearch } from '@/domain/names'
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
  const [query, setQuery] = useState('')
  const shown = useMemo(() => roster.players.filter((p) => matchesSearch(p, query)), [roster.players, query])
  const searching = query.trim() !== ''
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
      <div role="search" className="relative mb-1">
        <label htmlFor="member-search" className="sr-only">Rechercher un membre</label>
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
        <input
          id="member-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }}
          placeholder="Rechercher un membre" autoComplete="off" enterKeyHint="search"
          className="min-h-10 w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {searching && (
          <button type="button" aria-label="Effacer la recherche" onClick={() => setQuery('')}
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-2 text-slate-400 hover:bg-slate-800">
            <X className="size-4" />
          </button>
        )}
      </div>
      {searching && (
        <p aria-live="polite" className="py-2 text-xs text-slate-400">
          {shown.length === 0
            ? 'Aucun membre trouvé'
            : `${shown.length} membre${shown.length > 1 ? 's' : ''} sur ${roster.players.length}`}
        </p>
      )}
      <ul className="divide-y divide-slate-800">
        {shown.map((p) => {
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
