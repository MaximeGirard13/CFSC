import { Check } from 'lucide-react'

export type SelectionStep = 'draft' | 'published' | 'locked'

const STEPS: { key: SelectionStep; label: string; hint: string }[] = [
  { key: 'draft', label: 'Brouillon', hint: 'admins seulement' },
  { key: 'published', label: 'Publiés', hint: 'joueurs prévenus' },
  { key: 'locked', label: 'Verrouillés', hint: 'compos ouvertes' },
]

/** Où en sont les 10 (admins) : brouillon → publiés (même incomplets) → verrouillés (10 titulaires, compos ouvertes) */
export function SelectionSteps({ step }: { step: SelectionStep }) {
  const current = STEPS.findIndex((s) => s.key === step)
  return (
    <ol aria-label="Étapes des 10" className="mb-3 grid grid-cols-3 gap-1.5 text-center text-xs">
      {STEPS.map((s, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={s.key} aria-current={active ? 'step' : undefined}
            className={`rounded-xl border px-1.5 py-1 leading-tight ${active
              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
              : done ? 'border-slate-700 text-slate-300' : 'border-slate-800 text-slate-500'}`}>
            <span className="inline-flex items-center gap-1 font-semibold">
              {done ? <Check className="size-3.5" /> : `${i + 1}.`} {s.label}
            </span>
            <span className="block text-[11px] opacity-80">{s.hint}</span>
          </li>
        )
      })}
    </ol>
  )
}
