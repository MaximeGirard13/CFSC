import { Trophy } from 'lucide-react'
import { Select } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { mvpWinners } from '@/domain/stats'
import type { useHistory } from '@/hooks/useHistory'
import type { HistoryRow } from '@/types/database.types'

const VOTE_WINDOW_MS = 48 * 3600_000

/** Homme du match — visible seulement si l'admin a activé l'option */
export function MvpSection({ entry, api }: { entry: HistoryRow; api: ReturnType<typeof useHistory> }) {
  const { me, group, roster, week } = useApp()
  const { busy, run } = useAction()
  if (!group.mvp_vote_enabled) return null

  const votes = api.mvpVotes.filter((v) => v.match_id === entry.match_id)
  const winners = mvpWinners(votes)
  const players = [...entry.turquoise, ...entry.noire].filter((p) => !p.key.startsWith('guest:'))
  const match = week.matches.find((m) => m.id === entry.match_id)
  const end = match ? new Date(match.scheduled_at).getTime() + match.duration_min * 60_000 : 0
  const open = week.now.getTime() < end + VOTE_WINDOW_MS && players.some((p) => p.key === me.id)
  const mine = votes.find((v) => v.voter_player_id === me.id)?.voted_player_id ?? ''

  return (
    <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
      <p className="flex items-center gap-2 text-sm">
        <Trophy className="size-4 text-amber-300" />
        {winners.ids.length > 0
          ? <>Homme du match : <strong>{winners.ids.map(roster.nameOf).join(', ')}</strong> ({winners.votes} voix)</>
          : 'Homme du match : pas encore de vote'}
      </p>
      {open && (
        <Select aria-label="Mon vote pour l’homme du match" value={mine} disabled={busy}
          onChange={(e) => e.target.value && void run(
            () => api.voteMvp(entry.match_id, me.id, e.target.value), 'Vote enregistré')}>
          <option value="">Mon vote…</option>
          {players.filter((p) => p.key !== me.id).map((p) => (
            <option key={p.key} value={p.key}>{p.name}</option>
          ))}
        </Select>
      )}
    </div>
  )
}
