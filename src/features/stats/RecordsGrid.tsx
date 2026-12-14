import { Trophy } from 'lucide-react'
import { METRICS, formatMetric, summarize, type MetricKey } from '@/domain/footbarStats'
import { formatShortDate } from '@/domain/weeks'
import type { FootbarSession } from '@/services/footbar'

const RECORDS: MetricKey[] = ['distance', 'sprint_speed', 'intensity', 'sprint_count', 'shot_speed', 'goals_scored']

/** Meilleures valeurs du joueur, avec la date de la séance */
export function RecordsGrid({ history, timezone }: { history: FootbarSession[]; timezone: string }) {
  const records = RECORDS.map((k) => ({ k, best: summarize(history, k).best }))
    .filter((r) => r.best !== null && r.best.value > 0)
  if (!records.length) return null
  return (
    <ul className="grid grid-cols-2 gap-2">
      {records.map(({ k, best }) => (
        <li key={k} className="flex items-center gap-2 rounded-xl bg-slate-800 p-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-500/15 text-amber-300">
            <Trophy className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] leading-tight text-slate-400">{METRICS[k].label}</p>
            <p className="font-black tabular-nums">
              {formatMetric(k, best!.value)}
              {METRICS[k].unit && <span className="ml-0.5 text-[10px] font-medium text-slate-400">{METRICS[k].unit}</span>}
            </p>
            <p className="truncate text-[10px] text-slate-500">{formatShortDate(best!.date, timezone)}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
