import { LogOut, Shield, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useApp } from '@/context/AppContext'
import { supabase } from '@/lib/supabase'
import { NotificationCenter } from './NotificationCenter'
import { WeekSelector } from './WeekSelector'

function useRealtimeStatus() {
  const [connected, setConnected] = useState(false)
  useEffect(() => {
    const channel = supabase
      .channel(`status-${Math.random().toString(36).slice(2)}`)
      .subscribe((status) => setConnected(status === 'SUBSCRIBED'))
    return () => void supabase.removeChannel(channel)
  }, [])
  return connected
}

export function Header() {
  const { me, group, groups, selectGroup } = useApp()
  const connected = useRealtimeStatus()
  const iconLink = 'rounded-full p-2 hover:bg-slate-800'

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto max-w-lg space-y-1 px-3 py-2">
        <div className="flex items-center gap-2">
          <img src={group.logo_url ?? '/logo.jpg'} alt="" className="size-9 rounded-full object-cover" />
          <div className="min-w-0 flex-1">
            {groups.length > 1 ? (
              <select aria-label="Groupe" value={group.id} onChange={(e) => selectGroup(e.target.value)}
                className="max-w-full truncate bg-transparent text-sm font-black">
                {groups.map((g) => <option key={g.id} value={g.id} className="bg-slate-900">{g.name}</option>)}
              </select>
            ) : (
              <p className="truncate text-sm font-black">{group.name}</p>
            )}
            <p className="flex items-center gap-1 text-[11px] text-slate-400">
              <span className={`size-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              {connected ? 'En direct' : 'Reconnexion…'}
            </p>
          </div>
          <NotificationCenter />
          {me.is_admin && (
            <Link to="/admin" className={iconLink} aria-label="Administration"><Shield className="size-5" /></Link>
          )}
          <Link to="/compte" className={iconLink} aria-label="Mon compte"><UserRound className="size-5" /></Link>
          <button type="button" className={iconLink} aria-label="Se déconnecter" title="Se déconnecter"
            onClick={() => window.confirm('Te déconnecter ?') && void supabase.auth.signOut()}>
            <LogOut className="size-5" />
          </button>
        </div>
        <WeekSelector />
      </div>
    </header>
  )
}
