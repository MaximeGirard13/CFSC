import { Card } from '@/components/ui/basics'
import { Jersey } from '@/components/ui/Jersey'
import { useApp } from '@/context/AppContext'
import { jerseyRecords, type JerseyRecord } from '@/domain/stats'
import type { HistoryRow } from '@/types/database.types'

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Bilan des maillots : quelle couleur gagne le plus, et sous quel maillot j'ai joué */
export function JerseySummary({ history }: { history: HistoryRow[] }) {
  const { me } = useApp()
  const { teams, player } = jerseyRecords(history, me.id)
  const t = teams.turquoise.wins
  const n = teams.noire.wins
  const draws = teams.turquoise.draws
  const decided = t + n + draws
  if (decided === 0) return null
  const pct = (x: number) => `${(x / decided) * 100}%`

  return (
    <Card title="Bilan des maillots" subtitle={`${plural(decided, 'match')} avec score`}>
      <div className="flex items-center justify-between gap-2">
        <Jersey tone="turquoise" label={t} className="size-16" title={`Turquoises : ${plural(t, 'victoire')}`} />
        <div className="flex-1 space-y-1">
          <div className="flex h-3 overflow-hidden rounded-full bg-slate-800" aria-hidden>
            <span className="bg-cyan-400" style={{ width: pct(t) }} />
            <span className="bg-slate-500" style={{ width: pct(draws) }} />
            <span className="rounded-r-full bg-slate-950 ring-1 ring-slate-500 ring-inset" style={{ width: pct(n) }} />
          </div>
          <p className="flex justify-between text-[11px] text-slate-400">
            <span className="text-cyan-300">{plural(t, 'victoire')}</span>
            {draws > 0 && <span>{plural(draws, 'nul')}</span>}
            <span>{plural(n, 'victoire')}</span>
          </p>
        </div>
        <Jersey tone="noire" label={n} className="size-16" title={`Noires : ${plural(n, 'victoire')}`} />
      </div>
      {player.turquoise.played + player.noire.played > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 text-xs">
          <p className="col-span-2 text-sm font-semibold">Toi</p>
          <MyJersey tone="turquoise" label="En turquoise" record={player.turquoise} />
          <MyJersey tone="noire" label="En noir" record={player.noire} />
        </div>
      )}
    </Card>
  )
}

function MyJersey({ tone, label, record }: { tone: 'turquoise' | 'noire'; label: string; record: JerseyRecord }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-slate-800/50 p-2">
      <Jersey tone={tone} label={record.played} className="size-10" />
      <div>
        <p className="font-semibold">{label}</p>
        <p className="text-slate-400">
          {plural(record.played, 'match')}
          <br />
          {record.wins} V · {record.draws} N · {record.losses} D
        </p>
      </div>
    </div>
  )
}
