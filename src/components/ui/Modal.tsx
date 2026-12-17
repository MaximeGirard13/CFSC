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
      // Le titre reste en haut, seule la liste défile (la page derrière est figée, cf. index.css)
      className="mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-900 p-0 text-slate-100 backdrop:bg-black/70 open:flex sm:mb-auto sm:rounded-3xl"
    >
      <header className="flex shrink-0 items-center justify-between px-4 pt-4 pb-3">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-full p-2 hover:bg-slate-800">
          <X className="size-5" />
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {children}
      </div>
    </dialog>
  )
}
