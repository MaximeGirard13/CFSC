import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { formatDay, formatLongDate, formatShortDate, formatTime, matchPhase, weekBounds } from '@/domain/weeks'

export function WeekSelector() {
  const { week, timezone } = useApp()
  const { match, weekKey, weekMatches, now } = week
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
        <div className="min-w-0 flex-1 text-center">
          <p className="text-sm font-bold first-letter:uppercase">
            {match
              ? formatLongDate(match.scheduled_at, timezone)
              : `Semaine du ${formatDay(bounds.monday)} au ${formatDay(bounds.sunday)}`}
          </p>
          <p className="flex items-center justify-center gap-2 text-xs text-slate-400">
            {match ? `Coup d’envoi ${formatTime(match.scheduled_at, timezone)}` : 'Aucun match'}
            {phase === 'live' && <Badge tone="amber">En cours</Badge>}
            {phase === 'finished' && <Badge>Passé</Badge>}
            {phase === 'upcoming' && isNext && <Badge tone="emerald">Prochain match</Badge>}
          </p>
        </div>
        <button type="button" className={arrow} aria-label="Semaine suivante" onClick={() => week.shiftWeek(1)}>
          <ChevronRight className="size-5" />
        </button>
      </div>

      {weekMatches.length > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto">
          {weekMatches.map((m) => (
            <button key={m.id} type="button" onClick={() => week.selectMatch(m.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                m.id === match?.id ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-slate-300'
              }`}>
              {formatShortDate(m.scheduled_at, timezone)} {formatTime(m.scheduled_at, timezone)}
            </button>
          ))}
        </div>
      )}

      {!week.isHomeWeek && (
        <button type="button" onClick={week.goHome} className="mx-auto block text-xs font-semibold text-cyan-300">
          Revenir au prochain match
        </button>
      )}
    </div>
  )
}
