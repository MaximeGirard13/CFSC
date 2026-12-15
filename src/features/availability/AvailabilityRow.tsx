import { Check, Minus, X } from 'lucide-react'
import { Avatar } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import type { EffectiveStatus } from '@/domain/availability'
import { StatusBadge } from '@/features/group/StatusBadge'
import { displayName } from '@/hooks/usePlayers'
import type { AvailabilityStatus, DirectoryRow } from '@/types/database.types'

const choices = [
  { value: 'available', label: 'Disponible', icon: Check, active: 'bg-emerald-500 text-slate-950' },
  { value: 'unavailable', label: 'Indisponible', icon: X, active: 'bg-rose-600 text-white' },
  { value: null, label: 'Sans statut', icon: Minus, active: 'bg-slate-600 text-white' },
] as const

export function AvailabilityRow({ player, status, past, isMe, editable, busy, onChange }: {
  player: DirectoryRow; status: EffectiveStatus; past: boolean; isMe: boolean
  editable: boolean; busy: boolean; onChange: (status: AvailabilityStatus | null) => void
}) {
  const { roster } = useApp()
  const absent = status === 'injured' || status === 'long_absent'
  const current = status === 'none' ? null : status

  return (
    <li className={`rounded-2xl border p-3 ${isMe ? 'border-emerald-700 bg-slate-900' : 'border-slate-800 bg-slate-900/60'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Avatar name={displayName(player)} src={roster.avatarOf(player.id)} president={player.is_president} />
          <span>
            {displayName(player)}
            {isMe && <span className="text-emerald-400"> (moi)</span>}
          </span>
        </span>
        <StatusBadge status={status} past={past} />
      </div>
      {editable && !absent && (
        <div className="mt-2 grid grid-cols-3 gap-2">
          {choices.map(({ value, label, icon: Icon, active }) => (
            <button key={label} type="button" disabled={busy} aria-pressed={current === value}
              onClick={() => onChange(value)}
              className={`flex min-h-10 items-center justify-center gap-1 rounded-xl text-xs font-semibold ${
                current === value ? active : 'bg-slate-800 text-slate-300'
              }`}>
              <Icon className="size-4 shrink-0" /> {label}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}
