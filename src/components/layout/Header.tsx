import { ChevronDown, LogOut, Shield, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useApp } from '@/context/AppContext'
import { clearInviteCode, INVITE_EVENT, readInviteCode } from '@/features/auth/invite'
import { GroupSwitcher } from '@/features/group/GroupSwitcher'
import { supabase } from '@/lib/supabase'
import { GroupLogoImage } from './GroupLogoImage'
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

/**
 * Lien d'invitation suivi alors qu'on est déjà membre d'un groupe : sans ça, le code était
 * enregistré puis ignoré (seul l'écran « aucun groupe » le relisait).
 */
function usePendingInvite() {
  const [code, setCode] = useState(readInviteCode)
  useEffect(() => {
    const sync = () => setCode(readInviteCode())
    window.addEventListener(INVITE_EVENT, sync)
    return () => window.removeEventListener(INVITE_EVENT, sync)
  }, [])
  const dismiss = () => {
    clearInviteCode()
    setCode(null)
  }
  return [code, dismiss] as const
}

export function Header() {
  const { me, group } = useApp()
  const [confirm, confirmDialog] = useConfirm()
  const [switching, setSwitching] = useState(false)
  const [inviteCode, dismissInvite] = usePendingInvite()
  const { pathname, search } = useLocation()
  // Pas de bandeau semaine/match sur Groupe ni Historique ; en Administration, seulement dans « Match & dispos »
  const hideWeek = pathname === '/' || pathname === '/historique'
    || (pathname === '/admin' && (new URLSearchParams(search).get('onglet') ?? 'match') !== 'match')
  const connected = useRealtimeStatus()
  const iconLink = 'rounded-full p-2 hover:bg-slate-800'

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 pt-[env(safe-area-inset-top)] backdrop-blur">
      <div className="mx-auto max-w-lg space-y-1 px-3 py-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setSwitching(true)} aria-label="Changer de groupe"
            title="Changer de groupe" className="rounded-full ring-2 ring-transparent hover:ring-slate-600">
            <GroupLogoImage group={group} />
          </button>
          <div className="min-w-0 flex-1">
            <button type="button" onClick={() => setSwitching(true)}
              className="flex max-w-full items-center gap-1 text-left text-sm font-black">
              <span className="truncate">{group.name}</span>
              <ChevronDown className="size-4 shrink-0 text-slate-400" />
            </button>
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
            onClick={async () => {
              if (await confirm({ title: 'Te déconnecter ?', message: 'Tu devras te reconnecter pour revenir sur l’appli.', confirmLabel: 'Se déconnecter', tone: 'primary' })) {
                void supabase.auth.signOut()
              }
            }}>
            <LogOut className="size-5" />
          </button>
        </div>
        {/* Groupe et Historique ne dépendent pas d'une semaine : pas de sélecteur */}
        {!hideWeek && <WeekSelector />}
      </div>
      {switching && !inviteCode && <GroupSwitcher onClose={() => setSwitching(false)} />}
      {inviteCode && (
        <GroupSwitcher key={inviteCode} inviteCode={inviteCode}
          onClose={() => { dismissInvite(); setSwitching(false) }} />
      )}
      {confirmDialog}
    </header>
  )
}
