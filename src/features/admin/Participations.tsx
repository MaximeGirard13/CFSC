import { Armchair, Bandage, CalendarOff, Check, Scale, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Avatar, Badge, Card, EmptyState, Spinner } from '@/components/ui/basics'
import { Field, Select } from '@/components/ui/forms'
import { useApp } from '@/context/AppContext'
import {
  arbitrage, byPriority, CELL_LABELS, participationTable, type ArbitrageEntry, type Cell,
  type ParticipationColumn, type ParticipationRow,
} from '@/domain/participation'
import { formatShortDate, localParts } from '@/domain/weeks'
import { displayName } from '@/hooks/usePlayers'
import { useParticipations } from '@/hooks/useParticipations'
import type { DirectoryRow } from '@/types/database.types'

const CELL_STYLES: Record<Cell, { icon?: LucideIcon; text?: string; className: string }> = {
  played: { icon: Check, className: 'bg-emerald-500 text-slate-950' },
  starter: { icon: Check, className: 'border-2 border-emerald-400 text-emerald-300' },
  substitute: { text: 'R', className: 'border-2 border-sky-400 text-sky-300' },
  benched: { icon: Armchair, className: 'bg-amber-400 text-slate-950' },
  unavailable: { icon: X, className: 'bg-rose-500/25 text-rose-300' },
  injured: { icon: Bandage, className: 'bg-fuchsia-500/25 text-fuchsia-300' },
  long_absent: { icon: CalendarOff, className: 'bg-violet-500/25 text-violet-300' },
  none: { text: '?', className: 'bg-slate-800 text-slate-500' },
}

const LEGEND: Cell[] = ['played', 'benched', 'unavailable', 'injured', 'long_absent', 'none', 'starter', 'substitute']

function CellMark({ cell }: { cell: Cell }) {
  const style = CELL_STYLES[cell]
  const Icon = style.icon
  return (
    <span role="img" aria-label={CELL_LABELS[cell]} title={CELL_LABELS[cell]}
      className={`mx-auto grid size-7 place-items-center rounded-lg text-xs font-black ${style.className}`}>
      {Icon ? <Icon className="size-4" strokeWidth={2.5} /> : style.text}
    </span>
  )
}

const PERIODS = [
  { id: 'all', label: 'Tous', limit: undefined },
  { id: '10', label: '10 derniers', limit: 10 },
  { id: '5', label: '5 derniers', limit: 5 },
] as const
const SORTS = [
  { id: 'priority', label: 'Moins joué' },
  { id: 'most', label: 'Plus joué' },
  { id: 'name', label: 'Nom' },
] as const

const percent = (rate: number | null) => (rate === null ? '–' : `${Math.round(rate * 100)} %`)

/** Tableau des participations et aide à l'arbitrage (Administration, admins seulement) */
export function Participations() {
  const { group, roster, week, timezone } = useApp()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('all')
  const [sort, setSort] = useState<(typeof SORTS)[number]['id']>('priority')
  const matches = week.matches
  const matchIds = useMemo(() => matches.map((m) => m.id), [matches])
  const data = useParticipations(group.id, matchIds)
  const nameOf = (p: DirectoryRow) => displayName(p)

  const table = useMemo(() => participationTable({
    players: roster.players, matches, history: data.history, selections: data.selections,
    availabilities: data.availabilities, absences: data.absences, timezone, now: week.now,
    limit: PERIODS.find((p) => p.id === period)?.limit,
  }), [roster.players, matches, data, timezone, week.now, period])

  const rows = [...table.rows].sort((a, b) =>
    sort === 'name' ? nameOf(a.player).localeCompare(nameOf(b.player), 'fr')
      : sort === 'most' ? -byPriority(a, b, nameOf)
        : byPriority(a, b, nameOf))
  const next = table.columns.find((c) => c.upcoming)
  const decision = arbitrage(table.rows, next, nameOf)
  const playedCount = table.columns.filter((c) => !c.upcoming).length

  if (data.loading) return <Spinner />
  if (data.error) return <EmptyState>{data.error}</EmptyState>

  return (
    <>
      <p className="text-sm text-slate-400">
        Visible uniquement par les administrateurs. Les matchs annulés ne comptent pas.
      </p>
      {decision && <ArbitrageCard decision={decision} timezone={timezone} nameOf={nameOf} />}

      <Card title="Tableau des participations"
        subtitle={`${playedCount} match${playedCount > 1 ? 's' : ''} joué${playedCount > 1 ? 's' : ''} pris en compte`}>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Field label="Matchs">
            <Select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>
              {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Trier par">
            <Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
              {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </Field>
        </div>
        {table.columns.length === 0
          ? <EmptyState>Aucun match joué pour l’instant.</EmptyState>
          : <Grid rows={rows} columns={table.columns} timezone={timezone} />}
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-400">
          {LEGEND.map((cell) => (
            <li key={cell} className="flex items-center gap-2">
              <span className="shrink-0 scale-90"><CellMark cell={cell} /></span>
              {CELL_LABELS[cell]}{cell === 'starter' || cell === 'substitute' ? ' (à venir)' : ''}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          <b className="text-slate-400">J</b> : matchs joués. <b className="text-slate-400">NR</b> : disponible mais
          non retenu. <b className="text-slate-400">Taux</b> : matchs joués quand le joueur était disponible.
          Blessures et absences longue durée sont relevées au coup d’envoi de chaque match ; pour les matchs
          d’avant le 17 décembre 2026, seules celles encore en cours sont connues.
        </p>
      </Card>
    </>
  )
}

function Grid({ rows, columns, timezone }: {
  rows: ParticipationRow[]; columns: ParticipationColumn[]; timezone: string
}) {
  const { roster } = useApp()
  const sticky = 'sticky left-0 z-10 bg-slate-900'
  return (
    <div className="-mx-4 overflow-x-auto overscroll-x-contain">
      <table className="w-max border-separate border-spacing-0 text-sm">
        <thead>
          <tr className="text-[11px] text-slate-400">
            <th scope="col" className={`${sticky} min-w-32 py-2 pr-2 pl-4 text-left font-semibold`}>Joueur</th>
            <th scope="col" className="w-9 px-1 font-semibold" title="Matchs joués">J</th>
            <th scope="col" className="w-9 px-1 font-semibold" title="Disponible mais non retenu">NR</th>
            <th scope="col" className="w-12 px-1 font-semibold" title="Joués quand disponible">Taux</th>
            {columns.map((c) => {
              const [, month, day] = localParts(c.match.scheduled_at, timezone).day.split('-')
              return (
                <th key={c.match.id} scope="col" title={formatShortDate(c.match.scheduled_at, timezone)}
                  className={`w-10 px-0.5 font-semibold ${c.upcoming ? 'text-emerald-300' : ''}`}>
                  <span className="block leading-tight">{day}/{month}</span>
                  <span className="block text-[9px] font-normal leading-tight">{c.upcoming ? 'à venir' : '\u00a0'}</span>
                </th>
              )
            })}
            <th aria-hidden className="w-4" />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ player, cells, totals }) => (
            <tr key={player.id} className="[&>td]:border-t [&>td]:border-slate-800">
              <th scope="row" className={`${sticky} max-w-36 py-1.5 pr-2 pl-4 text-left font-medium`}>
                <span className="flex items-center gap-2">
                  <Avatar {...roster.avatarInfo(player.id)} size="sm" />
                  <span className="truncate">{displayName(player)}</span>
                </span>
              </th>
              <td className="text-center font-bold text-emerald-300">{totals.played}</td>
              <td className={`text-center font-bold ${totals.benched ? 'text-amber-300' : 'text-slate-600'}`}>{totals.benched}</td>
              <td className="text-center text-xs text-slate-400">{percent(totals.rate)}</td>
              {columns.map((c) => (
                <td key={c.match.id} className={`py-1 ${c.upcoming ? 'bg-emerald-500/5' : ''}`}>
                  <CellMark cell={cells.get(c.match.id)!} />
                </td>
              ))}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ArbitrageCard({ decision, timezone, nameOf }: {
  decision: NonNullable<ReturnType<typeof arbitrage>>; timezone: string; nameOf: (p: DirectoryRow) => string
}) {
  const { places, entries, extra, published } = decision
  const count = entries.length
  const summary = extra > 0
    ? `${count} joueurs disponibles pour ${places} places : ${extra} à laisser de côté.`
    : count === places
      ? `${count} joueurs disponibles pour ${places} places : pas d’arbitrage à faire.`
      : `${count} joueur${count > 1 ? 's' : ''} disponible${count > 1 ? 's' : ''} pour ${places} places : pas d’arbitrage, il en manque ${places - count}.`
  return (
    <Card title={<><Scale className="size-4 text-amber-300" />Arbitrage du prochain match</>}
      subtitle={formatShortDate(decision.match.scheduled_at, timezone)}>
      <p className={`text-sm ${extra > 0 ? 'font-semibold text-amber-200' : 'text-slate-300'}`}>{summary}</p>
      {extra > 0 && (
        <>
          <ol className="mt-3 space-y-1">
            {entries.map((entry) => (
              <ArbitrageLine key={entry.row.player.id} entry={entry} places={places} published={published} nameOf={nameOf} />
            ))}
          </ol>
          <p className="mt-3 text-xs text-slate-500">
            Ordre de priorité : le moins de matchs joués d’abord, puis le plus souvent laissé de côté alors
            qu’il était disponible. C’est une aide : la décision reste aux administrateurs, dans Les 10.
          </p>
        </>
      )}
    </Card>
  )
}

function ArbitrageLine({ entry, places, published, nameOf }: {
  entry: ArbitrageEntry; places: number; published: boolean; nameOf: (p: DirectoryRow) => string
}) {
  const { roster } = useApp()
  const { row, rank, inside, selected, tie } = entry
  return (
    <>
      {rank === places + 1 && (
        <li aria-hidden className="flex items-center gap-2 py-1 text-[11px] font-bold tracking-wide text-rose-300 uppercase">
          <span className="h-px flex-1 bg-rose-400/50" />Au-delà des {places} places<span className="h-px flex-1 bg-rose-400/50" />
        </li>
      )}
      <li className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${inside ? 'bg-slate-800/60' : 'bg-rose-500/10'}`}>
        <span className="w-5 text-right text-xs font-bold text-slate-500">{rank}</span>
        <Avatar {...roster.avatarInfo(row.player.id)} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{nameOf(row.player)}</span>
          <span className="block text-xs text-slate-400">
            {row.totals.played} joué{row.totals.played > 1 ? 's' : ''}
            {row.totals.benched > 0 && ` · ${row.totals.benched} non retenu`}
          </span>
        </span>
        <span className="flex flex-col items-end gap-0.5">
          {tie && <Badge tone="sky">Égalité</Badge>}
          {selected && inside && <Badge tone="emerald">Dans Les 10</Badge>}
          {selected && !inside && <Badge tone="rose">Dans Les 10, moins prioritaire</Badge>}
          {published && !selected && inside && <Badge tone="amber">Prioritaire, pas dans Les 10</Badge>}
        </span>
      </li>
    </>
  )
}
