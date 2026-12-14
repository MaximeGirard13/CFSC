import type { ReactNode } from 'react'
import { Copyright } from '@/components/layout/Copyright'

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-4 p-5">
      <div className="text-center">
        <img src="/logo.jpg" alt="" className="mx-auto size-28 rounded-full object-cover" />
        <h1 className="mt-4 text-2xl font-black">Classico du Mercredi</h1>
        <p className="text-sm text-slate-400">{title}</p>
      </div>
      {children}
      <Copyright />
    </main>
  )
}
