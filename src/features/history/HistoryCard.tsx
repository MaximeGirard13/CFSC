import { ChevronDown, Pencil, Trophy, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Badge, Button, Card, Avatar } from '@/components/ui/basics'
import { Jersey } from '@/components/ui/Jersey'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { mvpEnabled } from '@/domain/matchSlots'
import { matchOutcome, mvpWinners, type Side } from '@/domain/stats'
import { formatLongDate } from '@/domain/weeks'
import type { useHistory } from '@/hooks/useHistory'
import type { HistoryRow, SnapshotItem } from '@/types/database.types'
import { HistoryTeamsEditor } from './HistoryTeamsEditor'
import { MatchVideos } from './MatchVideos'
import { MvpSection } from './MvpSection'
import { ScoreInputs, toScore } from './ScoreInputs'

export function HistoryCard({ entry, api, defaultOpen = true }: {
  entry: HistoryRow; api: ReturnType<typeof useHistory>; defaultOpen?: boolean
}) {
  const { me, week, timezone, group, roster } = useApp()
  const navigate = useNavigate()
  const [open, setOpen] = useState(defaultOpen)
  const [editing, setEditing] = useState(false)
  const [editingTeams, setEditingTeams] = useState(false)
  const [score, setScore] = useState({
    turquoise: String(entry.score_turquoise ?? ''),
    noire: String(entry.score_noire ?? ''),
  })
  const { busy, run } = useAction()
  const mvpIds = mvpEnabled(group, week.matches?.find((m) => m.id === entry.match_id))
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

  const bodyId = `match-${entry.id}`
  return (
    <Card>
      {/* Toute la carte se replie sous la date, pour gagner de la place */}
      <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}
        className="-mx-2 -my-1 flex w-[calc(100%+1rem)] items-center gap-2 rounded-xl px-2 py-1 text-left hover:bg-slate-800/50">
        <h2 className="min-w-0 flex-1 truncate text-base font-bold first-letter:uppercase">
          {formatLongDate(entry.played_at, timezone)}
        </h2>
        {!open && <MiniScore entry={entry} />}
        <ChevronDown aria-hidden
          className={`size-5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={bodyId} className="mt-3">
          <Matchup entry={entry} mvpIds={mvpIds} />
          <p className="mt-2 text-xs text-slate-400">
            « {entry.title} » par {roster.currentName(entry.author_player_id, entry.author_name)}
            {entry.voters.length > 0
              && ` · Votes : ${entry.voters.map((v) => roster.currentName(v.key, v.name)).join(', ')}`}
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
        </div>
      )}
    </Card>
  )
}

/** Score en petit, à côté de la date quand la carte est repliée */
function MiniScore({ entry }: { entry: HistoryRow }) {
  if (entry.score_turquoise === null || entry.score_noire === null) return null
  return (
    <span aria-label={`Score : Turquoises ${entry.score_turquoise}, Noirs ${entry.score_noire}`}
      className="flex shrink-0 items-center gap-1 text-sm font-bold tabular-nums">
      <Jersey tone="turquoise" className="size-4" /> {entry.score_turquoise}
      <span aria-hidden className="text-slate-600">–</span>
      {entry.score_noire} <Jersey tone="noire" className="size-4" />
    </span>
  )
}

const SIDES = {
  turquoise: { label: 'Turquoises', box: 'border-cyan-500/40 bg-cyan-500/10', title: 'text-cyan-300' },
  noire: { label: 'Noirs', box: 'border-slate-700 bg-black/40', title: 'text-slate-100' },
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
            <Avatar {...roster.avatarInfo(p.key)} size="xs" />
            <span className="truncate">{roster.currentName(p.key, p.name)}</span>
            {mvpIds.includes(p.key) && <Trophy aria-label="Homme du match" className="size-3.5 shrink-0 text-amber-300" />}
          </li>
        ))}
      </ul>
    </div>
  )
}
