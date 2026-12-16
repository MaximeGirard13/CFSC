import { ChevronDown, Info } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

/** Explication repliée par défaut : un petit bouton (chevron) l'affiche ou la referme */
export function HelpToggle({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className={className}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 text-left text-xs font-semibold text-sky-300">
        <Info className="size-3.5 shrink-0" /> {label}
        <ChevronDown className={`size-3.5 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id={id} className="mt-1 space-y-1 text-xs text-slate-400">{children}</div>}
    </div>
  )
}
