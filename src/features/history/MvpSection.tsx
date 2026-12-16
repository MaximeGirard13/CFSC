import { Trophy } from 'lucide-react'
import { Select } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { mvpEnabled } from '@/domain/matchSlots'
import { mvpWinners } from '@/domain/stats'
import { mvpVoteDeadline } from '@/domain/weeks'
import type { useHistory } from '@/hooks/useHistory'
import type { HistoryRow } from '@/types/database.types'

/** Homme du match — visible seulement si l'option est activée pour ce match */
export function MvpSection({ entry, api }: { entry: HistoryRow; api: ReturnType<typeof useHistory> }) {
  const { me, group, roster, week, timezone } = useApp()
  const { busy, run } = useAction()
  if (!mvpEnabled(group, week.matches?.find((m) => m.id === entry.match_id))) return null

  const votes = api.mvpVotes.filter((v) => v.match_id === entry.match_id)
  const winners = mvpWinners(votes)
  const players = [...entry.turquoise, ...entry.noire].filter((p) => !p.key.startsWith('guest:'))
  // Le match est archivé, donc joué : le vote reste ouvert jusqu'à minuit le soir du match
  const voteOpen = week.now.getTime() < mvpVoteDeadline(entry.played_at, timezone).getTime()
  const amPlayer = players.some((p) => p.key === me.id)
  const open = voteOpen && amPlayer
  const mine = votes.find((v) => v.voter_player_id === me.id)?.voted_player_id ?? ''

  return (
    <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
      <p className="flex items-center gap-2 text-sm">
        <Trophy className="size-4 text-amber-300" />
        {winners.ids.length > 0
          ? <>Homme du match : <strong>{winners.ids.map(roster.nameOf).join(', ')}</strong> ({winners.votes} voix)</>
          : voteOpen ? 'Homme du match : pas encore de vote' : 'Homme du match : aucun vote (clos à minuit le soir du match)'}
      </p>
      {open && <p className="text-xs text-slate-400">Vote ouvert aux 10 jusqu’à minuit ce soir.</p>}
      {open && (
        <Select aria-label="Mon vote pour l’homme du match" value={mine} disabled={busy}
          onChange={(e) => e.target.value && void run(
            () => api.voteMvp(entry.match_id, me.id, e.target.value), 'Vote enregistré')}>
          <option value="">Mon vote…</option>
          {players.filter((p) => p.key !== me.id).map((p) => (
            <option key={p.key} value={p.key}>{roster.currentName(p.key, p.name)}</option>
          ))}
        </Select>
      )}
    </div>
  )
}
