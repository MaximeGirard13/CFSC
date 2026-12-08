import { Lock, LockOpen } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { isWindowOpen } from '@/domain/availability'
import { formatShortDate, formatTime, isLocked } from '@/domain/weeks'
import type { MatchRow } from '@/types/database.types'

export function OpeningBanner({ match }: { match: MatchRow }) {
  const { me, week, timezone } = useApp()
  const open = isWindowOpen(match, me.id, week.earlyIds(match.id), week.now)
  const locked = isLocked(match, week.now)

  const message = locked
    ? 'Match commencé ou passé : les disponibilités sont verrouillées.'
    : open
      ? 'La saisie est ouverte pour toi.'
      : match.availability_mode === 'players'
        ? 'Ouvert en avant-première à une sélection de joueurs.'
        : match.availability_opens_at
          ? `Ouverture ${formatShortDate(match.availability_opens_at, timezone)} à ${formatTime(match.availability_opens_at, timezone)}.`
          : 'La saisie n’est pas encore ouverte.'

  const Icon = open ? LockOpen : Lock
  return (
    <p className={`flex items-start gap-2 rounded-xl p-3 text-sm ${
      open ? 'bg-emerald-500/10 text-emerald-200' : 'bg-slate-900 text-slate-300'
    }`}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>
        {message}
        {me.is_admin && !locked && !open && ' En tant qu’admin, tu peux quand même modifier.'}
      </span>
    </p>
  )
}
