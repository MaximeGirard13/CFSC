import { Suspense, useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { Spinner } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { takeReturnPath } from '@/features/auth/returnPath'
import { PushInvite } from '@/features/profile/PushInvite'
import { useMatchLink } from '@/hooks/useMatchLink'
import { alignPhotos } from '@/lib/avatars'
import { BottomNav } from './BottomNav'
import { Copyright } from './Copyright'
import { GroupDeletionBanner } from './GroupDeletionBanner'
import { Header } from './Header'

const alignedUsers = new Set<string>()

export function AppShell() {
  const { me, week, roster, refreshSession } = useApp()
  const error = week.error ?? roster.error
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Notification touchée : semaine et match de la notification
  useMatchLink(week)

  // Photo commune à tous mes groupes : rattrape les groupes où elle manque (une fois par ouverture)
  useEffect(() => {
    if (!me.user_id || alignedUsers.has(me.user_id)) return
    alignedUsers.add(me.user_id)
    void alignPhotos(me.user_id).then(async (changed) => { if (changed) await Promise.all([refreshSession(), roster.refresh()]) })
      .catch(() => undefined)
  }, [me.user_id])

  // Après la connexion, rouvre l'onglet du lien d'origine (ex. lien WhatsApp vers /dispos)
  useEffect(() => {
    const target = takeReturnPath()
    if (target && target !== pathname) void navigate(target, { replace: true })
  }, []) // une seule fois, à l’ouverture

  // Une notification touchée alors que l'appli est ouverte nous envoie l'onglet à afficher
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const { type, url } = event.data ?? {}
      // Adresse interne uniquement (« //site » pointerait vers un autre site)
      if (type === 'navigate' && typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')) void navigate(url)
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [navigate])

  return (
    <>
      <Header />
      <main className="mx-auto max-w-lg space-y-4 px-3 pt-4 pb-28">
        <GroupDeletionBanner />
        {/* Mon compte a déjà l'interrupteur des notifications */}
        {pathname !== '/compte' && <PushInvite />}
        {error && <p role="alert" className="rounded-xl bg-rose-500/15 p-3 text-sm text-rose-200">{error}</p>}
        {week.loading || roster.loading ? (
          <Spinner />
        ) : (
          <Suspense fallback={<Spinner />}>
            <Outlet />
          </Suspense>
        )}
        <Copyright />
      </main>
      <BottomNav />
    </>
  )
}
