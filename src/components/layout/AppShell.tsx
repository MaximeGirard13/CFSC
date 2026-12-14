import { Suspense, useEffect } from 'react'
import { Outlet, useNavigate } from 'react-router'
import { Spinner } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { BottomNav } from './BottomNav'
import { Copyright } from './Copyright'
import { Header } from './Header'

export function AppShell() {
  const { week, roster } = useApp()
  const error = week.error ?? roster.error
  const navigate = useNavigate()

  // Une notification touchée alors que l'appli est ouverte nous envoie l'onglet à afficher
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const { type, url } = event.data ?? {}
      if (type === 'navigate' && typeof url === 'string' && url.startsWith('/')) void navigate(url)
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [navigate])

  return (
    <>
      <Header />
      <main className="mx-auto max-w-lg space-y-4 px-3 pt-4 pb-28">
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
