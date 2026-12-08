import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { Spinner } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { BottomNav } from './BottomNav'
import { Header } from './Header'

export function AppShell() {
  const { week, roster } = useApp()
  const error = week.error ?? roster.error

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
      </main>
      <BottomNav />
    </>
  )
}
