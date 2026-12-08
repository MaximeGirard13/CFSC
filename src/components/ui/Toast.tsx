import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { errorMessage } from '@/lib/supabase'

type Tone = 'success' | 'error'
const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; tone: Tone } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((message: string, tone: Tone = 'success') => {
    window.clearTimeout(timer.current)
    setToast({ message, tone })
    timer.current = window.setTimeout(() => setToast(null), 4000)
  }, [])

  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center">
        {toast && (
          <p className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${
            toast.tone === 'error' ? 'bg-rose-600 text-white' : 'bg-emerald-500 text-slate-950'
          }`}>
            {toast.message}
          </p>
        )}
      </div>
    </ToastContext>
  )
}

export const useToast = () => useContext(ToastContext)

/** Exécute une action asynchrone avec état « occupé » et message d'erreur */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = useCallback(
    async (action: () => Promise<unknown>, success?: string) => {
      setBusy(true)
      try {
        await action()
        if (success) toast(success)
        return true
      } catch (error) {
        toast(errorMessage(error), 'error')
        return false
      } finally {
        setBusy(false)
      }
    },
    [toast],
  )
  return { busy, run }
}
