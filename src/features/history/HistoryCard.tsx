import { Pencil, Trophy, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Badge, Button, Card, Photo } from '@/components/ui/basics'
import { Jersey } from '@/components/ui/Jersey'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { matchOutcome, mvpWinners, type Side } from '@/domain/stats'
import { formatLongDate } from '@/domain/weeks'
import type { useHistory } from '@/hooks/useHistory'
import type { HistoryRow, SnapshotItem } from '@/types/database.types'
import { HistoryTeamsEditor } from './HistoryTeamsEditor'
import { MatchVideos } from './MatchVideos'
import { MvpSection } from './MvpSection'
import { ScoreInputs, toScore } from './ScoreInputs'

export function HistoryCard({ entry, api }: { entry: HistoryRow; api: ReturnType<typeof useHistory> }) {
  const { me, week, timezone, group } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [editingTeams, setEditingTeams] = useState(false)
  const [score, setScore] = useState({
    turquoise: String(entry.score_turquoise ?? ''),
    noire: String(entry.score_noire ?? ''),
  })
  const { busy, run } = useAction()
  const mvpIds = group.mvp_vote_enabled
    ? mvpWinners(api.mvpVotes.filter((v) => v.match_id === entry.match_id)).ids
    : []

  const save = async () => {
    const ok = await run(
      () => api.setScore(entry.id, toScore(score.turquoise), toScore(score.noire)), 'Score enregistré')
    if (ok) setEditing(false)
  }

  const reload = () => {
    week.goToWeek(entry.week_key)
    week.selectMatch(entry.match_id)
    void navigate('/compos')
  }

  return (
    <Card title={<span className="first-letter:uppercase">{formatLongDate(entry.played_at, timezone)}</span>}>
      <Matchup entry={entry} mvpIds={mvpIds} />
      <p className="mt-2 text-xs text-slate-400">
        « {entry.title} » par {entry.author_name}
        {entry.voters.length > 0 && ` · Votes : ${entry.voters.map((v) => v.name).join(', ')}`}
      </p>

      <MvpSection entry={entry} api={api} />
      {editing && (
        <div className="mt-3 space-y-2">
          <ScoreInputs value={score} onChange={setScore} />
          <Button small disabled={busy} onClick={() => void save()}>Enregistrer le score</Button>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button small variant="secondary" onClick={reload}>Voir cette semaine</Button>
        {me.is_admin && (
          <>
            <Button small variant="ghost" onClick={() => setEditing(!editing)}>
              <Pencil className="size-4" /> Score
            </Button>
            <Button small variant="ghost" onClick={() => setEditingTeams(true)}>
              <Users className="size-4" /> Équipes
            </Button>
          </>
        )}
      </div>
      {editingTeams && <HistoryTeamsEditor entry={entry} api={api} onClose={() => setEditingTeams(false)} />}

      {/* Vidéos sous le score et les actions */}
      <MatchVideos matchId={entry.match_id} playedAt={entry.played_at} api={api} />
    </Card>
  )
}

const SIDES = {
  turquoise: { label: 'Turquoises', box: 'border-cyan-500/40 bg-cyan-500/10', title: 'text-cyan-300' },
  noire: { label: 'Noires', box: 'border-slate-700 bg-black/40', title: 'text-slate-100' },
} as const

/** Les deux maillots face à face, le score sur le maillot, et l'effectif de chaque équipe */
function Matchup({ entry, mvpIds }: { entry: HistoryRow; mvpIds: string[] }) {
  const outcome = matchOutcome(entry)
  const score = { turquoise: entry.score_turquoise, noire: entry.score_noire }
  const result = outcome === null
    ? <Badge>Score non saisi</Badge>
    : outcome === 'nul'
      ? <Badge tone="sky">Match nul</Badge>
      : <Badge tone="amber"><Trophy className="size-3" /> Victoire des {SIDES[outcome].label}</Badge>

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-center gap-3">
        {(['turquoise', 'noire'] as const).map((side, i) => (
          <div key={side} className={`flex items-center gap-3 ${i === 1 ? 'flex-row-reverse' : ''}`}>
            <div className="relative">
              {outcome === side && (
                <Trophy aria-hidden className="absolute -top-3 left-1/2 size-5 -translate-x-1/2 text-amber-300 drop-shadow" />
              )}
              <Jersey tone={side} label={score[side] ?? undefined} className="size-20"
                dimmed={outcome !== null && outcome !== 'nul' && outcome !== side}
                title={`Maillot ${SIDES[side].label}${score[side] === null ? '' : ` : ${score[side]} but${score[side] > 1 ? 's' : ''}`}`} />
            </div>
            {i === 0 && <span aria-hidden className="text-lg font-black text-slate-600">–</span>}
          </div>
        ))}
      </div>
      <p className="text-center">{result}</p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        {(['turquoise', 'noire'] as const).map((side) => (
          <TeamList key={side} side={side} team={entry[side]} won={outcome === side} mvpIds={mvpIds} />
        ))}
      </div>
    </div>
  )
}

function TeamList({ side, team, won, mvpIds }: { side: Side; team: SnapshotItem[]; won: boolean; mvpIds: string[] }) {
  const { me, roster } = useApp()
  const style = SIDES[side]
  return (
    <div className={`rounded-xl border p-2 ${style.box} ${won ? 'ring-1 ring-amber-400/60' : ''}`}>
      <h3 className={`mb-1 flex items-center gap-1.5 font-bold ${style.title}`}>
        <Jersey tone={side} className="size-5" /> {style.label}
      </h3>
      <ul className="space-y-1">
        {team.map((p) => (
          <li key={p.key} className={`flex items-center gap-1.5 ${p.key === me.id ? 'font-bold text-emerald-300' : ''}`}>
            <Photo src={roster.photoOf(p.key)} className="size-5" />
            <span className="truncate">{p.name}</span>
            {mvpIds.includes(p.key) && <Trophy aria-label="Homme du match" className="size-3.5 shrink-0 text-amber-300" />}
          </li>
        ))}
      </ul>
    </div>
  )
}
