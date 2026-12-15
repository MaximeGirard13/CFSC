import { Cake } from 'lucide-react'
import { Link } from 'react-router'
import { Badge, Card, Photo } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { upcomingBirthdays } from '@/domain/birthdays'
import { formatDay, localParts } from '@/domain/weeks'
import { displayName } from '@/hooks/usePlayers'

export function BirthdaysCard() {
  const { me, roster, week, timezone } = useApp()
  const today = localParts(week.now, timezone).day
  const birthdays = upcomingBirthdays(roster.players, today)

  return (
    <Card title={<><Cake className="size-5 text-amber-300" /> Prochains anniversaires</>}>
      <ul className="space-y-2">
        {birthdays.map(({ player, date, daysUntil, age }) => (
          <li key={player.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <Photo src={roster.avatarOf(player.id)} president={player.is_president} />
              <span>
                <span className="font-semibold">{displayName(player)}</span>
                <span className="text-slate-400"> · {formatDay(date)} · {age} ans</span>
              </span>
            </span>
            <Badge tone={daysUntil === 0 ? 'amber' : 'slate'}>
              {daysUntil === 0 ? 'Aujourd’hui 🎉' : `J-${daysUntil}`}
            </Badge>
          </li>
        ))}
      </ul>
      {birthdays.length === 0 && <p className="text-sm text-slate-400">Aucune date de naissance renseignée.</p>}
      {!me.birth_date && (
        <Link to="/compte" className="mt-3 block text-sm font-semibold text-cyan-300">
          Ajoute ta date de naissance →
        </Link>
      )}
    </Card>
  )
}
