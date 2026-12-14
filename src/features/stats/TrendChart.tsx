import { useId, useState, type PointerEvent } from 'react'
import { METRICS, TRENDS, formatMetric, series, type MetricKey } from '@/domain/footbarStats'
import { formatShortDate } from '@/domain/weeks'
import type { FootbarSession } from '@/services/footbar'

const W = 320
const H = 150
const PAD = { top: 12, right: 12, bottom: 22, left: 12 }

/** Courbe de progression d'un indicateur sur toutes les séances du joueur */
export function TrendChart({ history, timezone, currentId }: {
  history: FootbarSession[]; timezone: string; currentId?: number
}) {
  const available = TRENDS.filter((k) => series(history, k).length >= 2)
  const [metric, setMetric] = useState<MetricKey>(available[0] ?? 'distance')
  const [hover, setHover] = useState<number | null>(null)
  const gradient = useId()
  const key = available.includes(metric) ? metric : available[0]
  if (!key) return null

  const points = series(history, key)
  const values = points.map((p) => p.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || max || 1
  const lo = Math.max(0, min - span * 0.25)
  const hi = max + span * 0.15
  const x = (i: number) => PAD.left + (points.length === 1 ? 0.5 : i / (points.length - 1)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom)
  const average = values.reduce((a, b) => a + b, 0) / values.length
  const bestIndex = values.indexOf(max)

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1).toFixed(1)},${H - PAD.bottom} L${x(0).toFixed(1)},${H - PAD.bottom} Z`

  const selected = hover ?? points.length - 1
  const shown = points[selected]!
  const first = points[0]!
  const last = points[points.length - 1]!

  const pick = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = (event.clientX - box.left) / box.width
    const position = ratio * W
    let nearest = 0
    points.forEach((_, i) => { if (Math.abs(x(i) - position) < Math.abs(x(nearest) - position)) nearest = i })
    setHover(nearest)
  }

  return (
    <div>
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Indicateur">
        {available.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={k === key}
            onClick={() => { setMetric(k); setHover(null) }}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
              k === key ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}>
            {METRICS[k].label}
          </button>
        ))}
      </div>

      <div className="flex items-baseline justify-between gap-2" aria-live="polite">
        <p className="text-2xl font-black tabular-nums">
          {formatMetric(key, shown.value)}
          {METRICS[key].unit && <span className="ml-1 text-xs font-medium text-slate-400">{METRICS[key].unit}</span>}
        </p>
        <p className="text-xs text-slate-400">
          {formatShortDate(shown.date, timezone)}
          {shown.id === currentId && ' · ce match'}
          {selected === bestIndex && ' · record'}
        </p>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full touch-none select-none" aria-hidden>
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-emerald-400)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--color-emerald-400)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke="var(--color-slate-700)" />
        <line x1={PAD.left} x2={W - PAD.right} y1={y(average)} y2={y(average)}
          stroke="var(--color-slate-500)" strokeDasharray="4 4" />
        <path d={area} fill={`url(#${gradient})`} />
        <path d={line} fill="none" stroke="var(--color-emerald-400)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(selected)} x2={x(selected)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--color-slate-600)" />
        {points.map((p, i) => (
          <circle key={p.id} cx={x(i)} cy={y(p.value)} r={i === selected ? 5 : 3}
            fill={i === bestIndex ? 'var(--color-amber-300)' : 'var(--color-emerald-400)'}
            stroke="var(--color-slate-900)" strokeWidth="2" />
        ))}
        <text x={PAD.left} y={H - 6} fontSize="9" fill="var(--color-slate-400)">{formatShortDate(first.date, timezone)}</text>
        <text x={W - PAD.right} y={H - 6} textAnchor="end" fontSize="9" fill="var(--color-slate-400)">
          {formatShortDate(last.date, timezone)}
        </text>
        <text x={PAD.left + 2} y={y(average) - 4} fontSize="9" fill="var(--color-slate-300)"
          stroke="var(--color-slate-900)" strokeWidth="3" paintOrder="stroke">
          moyenne {formatMetric(key, average)}
        </text>
        <rect x="0" y="0" width={W} height={H} fill="transparent"
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)} />
      </svg>

      <p className="mt-1 flex items-center gap-3 text-[11px] text-slate-400">
        <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber-300" /> record</span>
        <span>Touche la courbe pour voir chaque match.</span>
      </p>

      <table className="sr-only">
        <caption>{METRICS[key].label} par séance</caption>
        <thead><tr><th>Date</th><th>{METRICS[key].label} ({METRICS[key].unit})</th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.id}><td>{formatShortDate(p.date, timezone)}</td><td>{formatMetric(key, p.value)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
