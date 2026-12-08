import { CalendarPlus } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Card } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { isWindowOpen } from '@/domain/availability'
import { formatLongDate, formatTime } from '@/domain/weeks'

/** Autres matchs à venir dont les disponibilités sont déjà ouvertes pour moi */
export function OpenWeeksCard() {
  const { me, week, timezone } = useApp()
  const navigate = useNavigate()
  const open = week.matches.filter(
    (m) => m.id !== week.nextMatch?.id && isWindowOpen(m, me.id, week.earlyIds(m.id), week.now),
  )
  if (!open.length) return null

  return (
    <Card title={<><CalendarPlus className="size-5 text-sky-300" /> Déjà ouvert pour toi</>}>
      <ul className="space-y-2">
        {open.map((m) => (
          <li key={m.id}>
            <button type="button" className="w-full rounded-xl bg-slate-800 p-3 text-left text-sm"
              onClick={() => {
                week.goToWeek(m.week_key)
                week.selectMatch(m.id)
                void navigate('/dispos')
              }}>
              <span className="font-semibold first-letter:uppercase">{formatLongDate(m.scheduled_at, timezone)}</span>
              <span className="text-slate-400"> · {formatTime(m.scheduled_at, timezone)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
