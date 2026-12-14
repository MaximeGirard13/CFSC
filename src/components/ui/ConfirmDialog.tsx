import { AlertTriangle, HelpCircle } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from './basics'

export type ConfirmOptions = {
  /** Question posée, courte : « Supprimer la compo ? » */
  title: string
  /** Ce qui va se passer, en une ou deux phrases */
  message?: ReactNode
  /** Mention d'avertissement en rouge, par ex. « C’est irréversible. » */
  warning?: ReactNode
  /** Libellé du bouton qui confirme : un verbe d'action (« Supprimer »), jamais « OK » */
  confirmLabel: string
  cancelLabel?: string
  /** danger : bouton rouge, pour ce qui efface ou retire */
  tone?: 'danger' | 'primary'
}

/**
 * Boîte de confirmation dans le style de l'appli, à la place de window.confirm.
 * <dialog> natif ouvert en modal : le reste de la page devient inerte (focus piégé), Échap ferme.
 * Un clic sur le fond annule, et le focus revient sur le bouton qui l'a ouverte.
 */
export function ConfirmDialog({
  title, message, warning, confirmLabel, cancelLabel = 'Annuler', tone = 'danger', onConfirm, onCancel,
}: ConfirmOptions & { onConfirm: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const textId = useId()

  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    dialog?.showModal()
    // Focus sur « Annuler » : un Entrée par réflexe ne détruit rien
    dialog?.querySelector<HTMLButtonElement>('[data-autofocus]')?.focus()
    return () => {
      dialog?.close()
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  const Icon = tone === 'danger' ? AlertTriangle : HelpCircle
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={message || warning ? textId : undefined}
      // stopPropagation : dans une autre modale (fiche joueur), Échap ne doit fermer que celle-ci
      onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onCancel() }}
      // Le contenu remplit la boîte : un clic dont la cible est la boîte elle-même vient du fond
      onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}
      className="mx-auto mt-auto mb-0 w-full max-w-sm overflow-hidden rounded-t-3xl border border-slate-800 bg-slate-900 p-0 text-slate-100 shadow-2xl backdrop:bg-black/70 backdrop:backdrop-blur-sm sm:mb-auto sm:rounded-3xl"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-3">
          <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full ${
            tone === 'danger' ? 'bg-rose-500/15 text-rose-400' : 'bg-cyan-500/15 text-cyan-300'
          }`}>
            <Icon className="size-5" />
          </span>
          <div className="min-w-0 pt-1">
            <h2 id={titleId} className="text-lg leading-snug font-bold">{title}</h2>
            {(message || warning) && (
              <div id={textId} className="mt-1.5 space-y-2 text-sm text-slate-300">
                {message && <div>{message}</div>}
                {warning && <p className="font-semibold text-rose-300">{warning}</p>}
              </div>
            )}
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="w-full sm:w-auto" data-autofocus onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} className="w-full sm:w-auto" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  )
}

/**
 * Remplace window.confirm : `if (!(await confirm({ ... }))) return`.
 * Renvoie aussi l'élément à afficher dans le composant ({dialog}).
 */
export function useConfirm() {
  const [pending, setPending] = useState<ConfirmOptions & { resolve: (ok: boolean) => void } | null>(null)
  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    [],
  )
  const close = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }
  const dialog = pending && (
    <ConfirmDialog {...pending} onConfirm={() => close(true)} onCancel={() => close(false)} />
  )
  return [confirm, dialog] as const
}
