import { ChevronDown, Info, Lock, LockOpen } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/basics'
import { MAX_REPLACEMENTS } from '@/domain/selection'

type Props = {
  locked: boolean
  /** Admin, 10 publiés, match pas encore joué */
  canToggle: boolean
  /** Changements non enregistrés : on enregistre ou on annule avant de poser le cadenas */
  dirty: boolean
  busy: boolean
  /** 10 titulaires publiés : sinon on ne peut pas verrouiller (migration 061) */
  fullTeam: boolean
  onToggle: () => void
}

/** Cadenas des 10 (migration 050) : bouton pour les admins, explication repliée pour tout le monde */
export function SelectionLock({ locked, canToggle, dirty, busy, fullTeam, onToggle }: Props) {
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
          <Button small variant="secondary" disabled={busy || (!locked && (dirty || !fullTeam))} onClick={onToggle}>
            {locked ? <LockOpen className="size-4" /> : <Lock className="size-4" />}
            {locked ? 'Déverrouiller' : 'Verrouiller'}
          </Button>
        )}
      </div>
      {canToggle && !locked && dirty && (
        <p className="text-xs text-amber-200">Enregistre ou annule tes changements avant de verrouiller.</p>
      )}
      {canToggle && !locked && !dirty && !fullTeam && (
        <p className="text-xs text-amber-200">Il faut 10 titulaires publiés pour verrouiller et ouvrir les compos.</p>
      )}
      <button type="button" aria-expanded={help} aria-controls="aide-cadenas" onClick={() => setHelp((h) => !h)}
        className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
        <Info className="size-3.5" /> À quoi sert le cadenas ?
        <ChevronDown className={`size-3.5 transition-transform ${help ? 'rotate-180' : ''}`} />
      </button>
      {help && (
        <div id="aide-cadenas" className="space-y-1 text-xs text-slate-400">
          <p>
            Les 10 peuvent être publiés même s’il manque des joueurs. C’est le cadenas qui ouvre les compos :
            tant qu’il est ouvert, on ne peut ni proposer, ni voter, ni choisir la compo définitive.
          </p>
          <p>
            Un admin le ferme dès que 10 titulaires sont publiés : les joueurs du match sont prévenus que les
            compos sont ouvertes. Il se ferme aussi tout seul au choix de la compo définitive, et peut être rouvert
            tant que le match n’a pas commencé.
          </p>
          <p>
            Tant qu’il est fermé, personne ne peut changer, republier ni mettre en brouillon les 10. Un joueur qui
            se déclare blessé ou absent pour une longue durée reste aussi dans la liste.
          </p>
          <p>
            S’il faut remplacer quelqu’un, un admin ouvre le cadenas, met le remplaçant à la place, puis publie.
            Les compos sont gardées : le nouveau joueur prend la place exacte de celui qui sort (même équipe,
            même position). S’il n’y a pas encore de remplaçant, on peut publier à 9 : sa place attend dans les
            compos le joueur ajouté plus tard. La compo définitive est annulée (elle redevient une compo proposée)
            et tous les votes repartent de zéro.
          </p>
          <p>
            Quand l’admin referme le cadenas, les joueurs du match (titulaires et remplaçants) reçoivent une
            notification pour voter à nouveau.
          </p>
          <p>
            Jusqu’à {MAX_REPLACEMENTS} joueurs changés ou retirés à la fois. Au-delà, c’est une autre équipe : les
            compos sont effacées.
          </p>
        </div>
      )}
    </div>
  )
}
