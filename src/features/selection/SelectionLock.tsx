import { ChevronDown, Info, Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/basics'

type Props = {
  locked: boolean
  /** Admin, 10 publiés, match pas encore joué */
  canToggle: boolean
  /** Changements non enregistrés : on enregistre ou on annule avant de poser le cadenas */
  dirty: boolean
  busy: boolean
  onToggle: () => void
}

/** Cadenas des 10 (migration 050) : bouton pour les admins, explication repliée pour tout le monde */
export function SelectionLock({ locked, canToggle, dirty, busy, onToggle }: Props) {
  const [help, setHelp] = useState(false)
  if (!locked && !canToggle) return null

  return (
    <div className="mb-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {locked ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300">
            <Lock className="size-4" /> Les 10 sont verrouillés
          </p>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-sm text-slate-400">
            <LockOpen className="size-4" /> Les 10 sont modifiables
          </p>
        )}
        {canToggle && (
          <Button small variant="secondary" disabled={busy || (!locked && dirty)} onClick={onToggle}>
            {locked ? <LockOpen className="size-4" /> : <Lock className="size-4" />}
            {locked ? 'Déverrouiller' : 'Verrouiller'}
          </Button>
        )}
      </div>
      {canToggle && !locked && dirty && (
        <p className="text-xs text-amber-200">Enregistre ou annule tes changements avant de verrouiller.</p>
      )}
      <button type="button" aria-expanded={help} aria-controls="aide-cadenas" onClick={() => setHelp((h) => !h)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
        <Info className="size-3.5" /> À quoi sert le cadenas ?
        <ChevronDown className={`size-3.5 transition-transform ${help ? 'rotate-180' : ''}`} />
      </button>
      {help && (
        <div id="aide-cadenas" className="space-y-1 text-xs text-slate-400">
          <p>
            Le cadenas fige la liste des 10 et des remplaçants. Il se ferme tout seul dès qu’un admin choisit la
            compo définitive. Les admins peuvent aussi le fermer ou l’ouvrir à la main, à tout moment.
          </p>
          <p>
            Tant qu’il est fermé, personne ne peut changer, republier ni mettre en brouillon les 10. Les compos
            proposées et la compo définitive restent donc en place. Un joueur qui se déclare blessé ou absent
            pour une longue durée reste aussi dans la liste.
          </p>
          <p>
            Chacun peut toujours modifier sa dispo. S’il faut remplacer quelqu’un, un admin ouvre le cadenas,
            fait le changement, publie, puis le referme.
          </p>
        </div>
      )}
    </div>
  )
}
