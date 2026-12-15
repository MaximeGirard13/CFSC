import { MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { Photo } from '@/components/ui/basics'
import { Jersey } from '@/components/ui/Jersey'
import { useApp } from '@/context/AppContext'
import type { SlotKey } from '@/domain/selection'

/**
 * Capteurs du glisser-déposer des équipes.
 * Pas de PointerSensor : au doigt, le navigateur envoie « pointerdown » avant « touchstart », le PointerSensor
 * prenait donc la main, puis le défilement de la page l'annulait (pointercancel) : rien ne bougeait sur téléphone.
 * Souris : dès 8 px de déplacement. Doigt : appui de 200 ms sans bouger, pour laisser la page défiler normalement.
 */
export function useTeamSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
  )
}

const tones = {
  turquoise: { box: 'border-cyan-500/50 bg-cyan-500/10', title: 'text-cyan-300', chip: 'bg-cyan-500 text-slate-950' },
  noire: { box: 'border-slate-600 bg-black/40', title: 'text-slate-200', chip: 'bg-slate-950 text-slate-100 border border-slate-600' },
}

function PlayerChip({ id, className, picked, onPick }: {
  id: SlotKey; className: string; picked: boolean; onPick: (key: SlotKey) => void
}) {
  const { roster } = useApp()
  const drag = useDraggable({ id })
  const drop = useDroppable({ id })
  const { transform } = drag

  return (
    <li ref={drop.setNodeRef}>
      <button
        ref={drag.setNodeRef}
        type="button"
        {...drag.listeners}
        {...drag.attributes}
        aria-pressed={picked}
        onClick={() => onPick(id)}
        onContextMenu={(e) => e.preventDefault()}
        style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 40 } : undefined}
        className={`relative min-h-12 w-full touch-manipulation rounded-xl [-webkit-touch-callout:none] px-2 text-sm font-bold select-none ${className} ${
          picked ? 'ring-4 ring-amber-400' : ''
        } ${drop.isOver && !drag.isDragging ? 'ring-2 ring-emerald-400' : ''} ${drag.isDragging ? 'opacity-80 shadow-2xl' : ''}`}
      >
        <span className="flex items-center justify-center gap-1.5">
          <Photo src={roster.photoOf(id)} president={roster.isPresident(id)} className="size-5" />
          <span className="truncate">{roster.nameOf(id)}</span>
        </span>
        <span className="block text-[10px] font-medium opacity-70">{roster.byId.get(id)?.position ?? 'Invité'}</span>
      </button>
    </li>
  )
}

export function TeamColumn({ name, tone, keys, picked, onPick }: {
  name: string; tone: keyof typeof tones; keys: SlotKey[]
  picked: SlotKey | null; onPick: (key: SlotKey) => void
}) {
  const style = tones[tone]
  return (
    <div className={`rounded-2xl border p-2 ${style.box}`}>
      <h3 className={`mb-2 flex items-center justify-center gap-1.5 text-sm font-black ${style.title}`}>
        <Jersey tone={tone} className="size-7" /> {name}
      </h3>
      <ul className="space-y-2">
        {keys.map((key) => (
          <PlayerChip key={key} id={key} className={style.chip} picked={picked === key} onPick={onPick} />
        ))}
      </ul>
    </div>
  )
}
