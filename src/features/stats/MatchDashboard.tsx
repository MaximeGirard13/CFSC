import { Minus, TrendingDown, TrendingUp, Trophy } from 'lucide-react'
import {
  BALL, METRICS, PHYSICAL, formatMetric, summarize, type MetricKey,
} from '@/domain/footbarStats'
import type { FootbarSession } from '@/services/footbar'

/** Écart à la moyenne : icône + signe, jamais la couleur seule */
export function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null
  const rounded = Math.round(delta)
  const Icon = rounded > 0 ? TrendingUp : rounded < 0 ? TrendingDown : Minus
  const tone = rounded > 0 ? 'bg-emerald-500/15 text-emerald-300' : rounded < 0 ? 'bg-rose-500/15 text-rose-300' : 'bg-slate-700/60 text-slate-300'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${tone}`}>
      <Icon className="size-3.5" aria-hidden />
      {rounded > 0 ? '+' : ''}{rounded} % vs ta moyenne
    </span>
  )
}

function Value({ k, value, className = '' }: { k: MetricKey; value: number; className?: string }) {
  const unit = METRICS[k].unit
  return (
    <span className={`font-black tabular-nums ${className}`}>
      {formatMetric(k, value)}
      {unit && <span className="ml-0.5 text-[0.6em] font-medium text-slate-400">{unit}</span>}
    </span>
  )
}

/** Gros chiffre de la séance : la distance, avec quelques repères autour */
function Hero({ session, history }: { session: FootbarSession; history: FootbarSession[] }) {
  const distance = METRICS.distance.value(session)
  const side: MetricKey[] = ['sprint_speed', 'playing_time', 'sprint_count']
  const summary = summarize(history, 'distance', session)
  return (
    <div className="rounded-2xl bg-gradient-to-br from-emerald-500/20 via-slate-900 to-cyan-500/10 p-4 ring-1 ring-emerald-500/20">
      {distance !== null && (
        <>
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-300">Distance parcourue</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <Value k="distance" value={distance} className="text-5xl" />
            {summary.isRecord && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                <Trophy className="size-3.5" aria-hidden /> Record
              </span>
            )}
          </p>
          <div className="mt-2"><DeltaBadge delta={summary.delta} /></div>
        </>
      )}
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {side.map((k) => {
          const value = METRICS[k].value(session)
          if (value === null) return null
          return (
            <div key={k} className="rounded-xl bg-slate-950/50 p-2 text-center">
              <dd className="text-xl"><Value k={k} value={value} /></dd>
              <dt className="text-[11px] leading-tight text-slate-400">{METRICS[k].label}</dt>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

/** Barre par indicateur : longueur = % du record, trait = moyenne des autres séances */
function IntensityBars({ session, history }: { session: FootbarSession; history: FootbarSession[] }) {
  const rows = PHYSICAL.map((k) => ({ k, value: METRICS[k].value(session), summary: summarize(history, k, session) }))
    .filter((r): r is typeof r & { value: number } => r.value !== null && r.summary.best !== null && r.summary.best.value > 0)
  if (!rows.length) return null
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold">Ton match face à tes records</h3>
      <ul className="space-y-2.5">
        {rows.map(({ k, value, summary }) => {
          const best = summary.best!.value
          const pct = Math.min(100, (value / best) * 100)
          const avg = summary.average === null ? null : Math.min(100, (summary.average / best) * 100)
          return (
            <li key={k}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="flex items-center gap-1 text-slate-300">
                  {METRICS[k].label}
                  {summary.isRecord && <Trophy className="size-3 text-amber-300" aria-label="record" />}
                </span>
                <span className="text-sm"><Value k={k} value={value} /></span>
              </div>
              <div className="relative mt-1 h-2 rounded-full bg-slate-800"
                title={`${Math.round(pct)} % de ton record${summary.average === null ? '' : ` · moyenne ${formatMetric(k, summary.average)}`}`}>
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400" style={{ width: `${pct}%` }} />
                {avg !== null && (
                  <span aria-hidden className="absolute -top-1 h-4 w-0.5 rounded bg-slate-100 ring-2 ring-slate-900"
                    style={{ left: `calc(${avg}% - 1px)` }} />
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 flex items-center gap-3 text-[11px] text-slate-400">
        <span className="flex items-center gap-1"><span className="h-2 w-5 rounded-full bg-emerald-500" /> % de ton record</span>
        <span className="flex items-center gap-1"><span className="h-3 w-0.5 rounded bg-slate-100" /> ta moyenne</span>
      </p>
    </section>
  )
}

/** Tuiles simples tant qu'il n'y a qu'une séance (rien à comparer) */
function PhysicalTiles({ session }: { session: FootbarSession }) {
  const tiles = PHYSICAL.filter((k) => !['distance', 'sprint_speed', 'sprint_count'].includes(k))
    .map((k) => ({ k, value: METRICS[k].value(session) }))
    .filter((t): t is { k: MetricKey; value: number } => t.value !== null)
  if (!tiles.length) return null
  return (
    <dl className="grid grid-cols-3 gap-2">
      {tiles.map(({ k, value }) => (
        <div key={k} className="rounded-xl bg-slate-800 p-2 text-center">
          <dd className="text-lg"><Value k={k} value={value} /></dd>
          <dt className="text-[11px] leading-tight text-slate-400">{METRICS[k].label}</dt>
        </div>
      ))}
    </dl>
  )
}

function BallStats({ session }: { session: FootbarSession }) {
  const tiles = BALL.map((k) => ({ k, value: METRICS[k].value(session) }))
    .filter((t): t is { k: MetricKey; value: number } => t.value !== null)
  if (!tiles.length) return null
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold">Avec le ballon</h3>
      <dl className="flex flex-wrap gap-2">
        {tiles.map(({ k, value }) => (
          <div key={k} className="min-w-20 flex-1 rounded-xl bg-slate-800 p-2 text-center">
            <dd className="text-lg"><Value k={k} value={value} /></dd>
            <dt className="text-[11px] leading-tight text-slate-400">{METRICS[k].label}</dt>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Effort ressenti sur 10, en jauge segmentée */
function Effort({ rpe }: { rpe: number | null }) {
  if (rpe === null) return null
  return (
    <section>
      <div className="mb-1.5 flex items-baseline justify-between text-sm">
        <h3 className="font-bold">Effort ressenti</h3>
        <span className="font-black tabular-nums">{rpe}<span className="text-xs font-medium text-slate-400"> / 10</span></span>
      </div>
      <div className="flex gap-0.5" role="meter" aria-valuemin={0} aria-valuemax={10} aria-valuenow={rpe} aria-label="Effort ressenti">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-sm ${i < rpe ? (i < 4 ? 'bg-emerald-500' : i < 7 ? 'bg-amber-400' : 'bg-rose-500') : 'bg-slate-800'}`} />
        ))}
      </div>
    </section>
  )
}

/** Tableau de bord de la séance du match */
export function MatchDashboard({ session, history }: { session: FootbarSession; history: FootbarSession[] }) {
  const comparable = history.some((s) => s.id !== session.id)
  return (
    <div className="space-y-5">
      <Hero session={session} history={history} />
      {comparable ? <IntensityBars session={session} history={history} /> : <PhysicalTiles session={session} />}
      <BallStats session={session} />
      <Effort rpe={session.rpe} />
    </div>
  )
}
