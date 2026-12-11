import { Pencil, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card, Photo } from '@/components/ui/basics'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatLongDate } from '@/domain/weeks'
import type { useHistory } from '@/hooks/useHistory'
import type { HistoryRow } from '@/types/database.types'
import { HistoryTeamsEditor } from './HistoryTeamsEditor'
import { MvpSection } from './MvpSection'
import { ScoreInputs, toScore } from './ScoreInputs'

export function HistoryCard({ entry, api }: { entry: HistoryRow; api: ReturnType<typeof useHistory> }) {
  const { me, week, timezone, roster } = useApp()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [editingTeams, setEditingTeams] = useState(false)
  const [score, setScore] = useState({
    turquoise: String(entry.score_turquoise ?? ''),
    noire: String(entry.score_noire ?? ''),
  })
  const { busy, run } = useAction()
  const hasScore = entry.score_turquoise !== null && entry.score_noire !== null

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
      <p className="mb-2 text-center text-3xl font-black">
        {hasScore ? (
          <>
            <span className="text-cyan-300">{entry.score_turquoise}</span>
            <span className="text-slate-600"> – </span>
            <span>{entry.score_noire}</span>
          </>
        ) : (
          <span className="text-sm font-medium text-slate-500">Score non saisi</span>
        )}
      </p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        {([['Turquoises', entry.turquoise, 'bg-cyan-500/10'], ['Noires', entry.noire, 'bg-black/40']] as const).map(
          ([label, team, tone]) => (
            <div key={label} className={`rounded-xl p-2 ${tone}`}>
              <h3 className="mb-1 font-bold">{label}</h3>
              <ul className="space-y-1">
                {team.map((p) => (
                  <li key={p.key} className="flex items-center gap-1.5">
                    <Photo src={roster.photoOf(p.key)} className="size-5" />
                    <span className="truncate">{p.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ),
        )}
      </div>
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
    </Card>
  )
}
