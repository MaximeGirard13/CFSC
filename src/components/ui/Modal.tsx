import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

/** Feuille modale basée sur <dialog> (gestion native du focus et de la touche Échap) */
export function Modal({ title, onClose, children }: {
  title: string; onClose: () => void; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-800 bg-slate-900 p-4 text-slate-100 backdrop:bg-black/70 sm:mb-auto sm:rounded-3xl"
    >
      <header className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-full p-2 hover:bg-slate-800">
          <X className="size-5" />
        </button>
      </header>
      <div className="space-y-3 pb-2">{children}</div>
    </dialog>
  )
}
