import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLocation } from 'react-router'
import { Badge } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { formatShortDate, formatTime, formatWeekRange, matchPhase, weekBounds } from '@/domain/weeks'

export function WeekSelector() {
  const { week, timezone } = useApp()
  const { pathname } = useLocation()
  // Administration › Match & dispos : les matchs annulés y restent visibles, pour les rétablir
  const admin = pathname === '/admin'
  const { weekKey, now } = week
  const listed = admin ? week.weekAllMatches : week.weekShownMatches
  // Semaine sans match actif : on montre le match annulé plutôt qu'une semaine vide
  const match = admin ? week.adminMatch : week.match ?? listed.findLast((m) => m.cancelled_at)
  // Badges dans l'ordre chronologique ; numéro = rang du match (1 à 3), même si le match 2 tombe avant le 1.
  // Vieux matchs d'essai sans rang distinct : numérotés dans l'ordre
  const bySlot = new Set(listed.map((m) => m.slot ?? 1)).size === listed.length
  const weekMatches = [...listed].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
  const bounds = weekBounds(weekKey)
  const phase = match ? matchPhase(match, now) : null
  const isNext = match && week.nextMatch?.id === match.id
  const arrow = 'rounded-full p-2 hover:bg-slate-800'

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <button type="button" className={arrow} aria-label="Semaine précédente" onClick={() => week.shiftWeek(-1)}>
          <ChevronLeft className="size-5" />
        </button>
        <p className="min-w-0 flex-1 text-center text-sm font-bold ">
          Semaine du {formatWeekRange(bounds.monday, bounds.sunday)}
        </p>
        <button type="button" className={arrow} aria-label="Semaine suivante" onClick={() => week.shiftWeek(1)}>
          <ChevronRight className="size-5" />
        </button>
      </div>

      {/* Matchs de la semaine (1 à 3), puis le coup d'envoi du match choisi */}
      {weekMatches.length > 0 && (
        <div className="flex justify-center gap-2 overflow-x-auto">
          {weekMatches.map((m, i) => (
            <button key={m.id} type="button" onClick={() => week.selectMatch(m.id)}
              disabled={!admin && Boolean(m.cancelled_at)}
              aria-pressed={m.id === match?.id}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                m.id === match?.id ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              } ${m.cancelled_at ? 'line-through opacity-70' : ''}`}>
              {weekMatches.length > 1 && `Match ${bySlot ? (m.slot ?? 1) : i + 1} · `}{formatShortDate(m.scheduled_at, timezone)} {formatTime(m.scheduled_at, timezone)}
              {m.cancelled_at && <span className="no-underline"> (annulé)</span>}
            </button>
          ))}
        </div>
      )}

      <p className="flex items-center justify-center gap-2 text-xs text-slate-400">
        {/* L'heure du coup d'envoi est déjà dans le badge du match */}
        {!match && 'Aucun match'}
        {match?.cancelled_at && <Badge tone="rose">Annulé</Badge>}
        {phase === 'live' && <Badge tone="amber">En cours</Badge>}
        {phase === 'finished' && <Badge>Passé</Badge>}
        {phase === 'upcoming' && isNext && <Badge tone="emerald">Prochain match</Badge>}
      </p>

      {!week.isHomeWeek && (
        <button type="button" onClick={week.goHome} className="mx-auto block text-xs font-semibold text-cyan-300">
          Revenir au prochain match
        </button>
      )}
    </div>
  )
}
