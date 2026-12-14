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
          const fullName = `${p.first_name}${p.last_name ? ` ${p.last_name}` : ''}`
          const identity = [p.nickname && `« ${p.nickname} »`, p.position].filter(Boolean).join(' · ')
          const record = s
            ? `${s.played} match${s.played > 1 ? 's' : ''} · ${s.wins} victoire${s.wins > 1 ? 's' : ''}`
            : 'Aucun match joué'
          return (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <Avatar name={displayName(p)} src={roster.avatarOf(p.id)} />
              {/* Même gabarit pour tout le monde : nom (+ ADMIN) / surnom · poste / statut + bilan */}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold leading-5">
                  <span className="truncate" title={fullName}>{fullName}</span>
                  {p.is_admin && <span className="shrink-0"><Badge tone="cyan">ADMIN</Badge></span>}
                </p>
                <p className="truncate text-xs leading-4 text-slate-400">{identity}</p>
                <div className="flex min-w-0 items-center gap-2 text-xs leading-4 text-slate-400">
                  {next && nextDay && (
                    <span className="shrink-0">
                      <StatusBadge past={past} status={effectiveStatus(p, byPlayer.get(p.id), nextDay)} />
                    </span>
                  )}
                  <span className="truncate">{record}</span>
                </div>
                {p.email && p.id !== me.id && (
                  <a href={`mailto:${p.email}`} className="flex min-w-0 items-center gap-1 text-xs text-cyan-300">
                    <Mail aria-hidden className="size-3 shrink-0" /> <span className="truncate">{p.email}</span>
                  </a>
                )}
              </div>
              {me.is_admin && (
                <button type="button" aria-label={`Modifier ${displayName(p)}`} onClick={() => setEditing(p.id)}
                  className="shrink-0 self-center rounded-full p-2 text-slate-400 hover:bg-slate-800">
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
