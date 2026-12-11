import { Activity, CalendarCheck, History, MapPin, Shirt, Users, UsersRound } from 'lucide-react'
import { NavLink } from 'react-router'

const tabs = [
  { to: '/', label: 'Groupe', icon: UsersRound },
  { to: '/dispos', label: 'Dispos', icon: CalendarCheck },
  { to: '/les-10', label: 'Les 10', icon: Users },
  { to: '/compos', label: 'Compos', icon: Shirt },
  { to: '/historique', label: 'Historique', icon: History },
  { to: '/stats', label: 'Stats', icon: Activity },
  { to: '/trajet', label: 'Trajet', icon: MapPin },
]

export function BottomNav() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-slate-900/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid max-w-lg grid-cols-7">
        {tabs.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} end className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium ${
                isActive ? 'text-emerald-400' : 'text-slate-400'
              }`}>
              <Icon className="size-5" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
