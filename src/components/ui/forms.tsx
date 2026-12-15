import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import type { PlayerPosition } from '@/types/database.types'

export const POSITIONS: PlayerPosition[] = ['Gardien', 'Défenseur', 'Milieu', 'Attaquant', 'Polyvalent']

export const inputClass =
  'min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-base text-slate-100 ' +
  'placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none disabled:opacity-50'

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-semibold text-slate-400">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  )
}

export const Input = ({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) => (
  <input {...props} className={`${inputClass} ${className}`} />
)

export const Select = (props: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select {...props} className={`${inputClass} pr-10`} />
)

export const PositionSelect = (props: SelectHTMLAttributes<HTMLSelectElement>) => (
  <Select {...props}>
    {POSITIONS.map((p) => <option key={p}>{p}</option>)}
  </Select>
)

export function Toggle({ label, description, checked, onChange, disabled }: {
  label: string; description?: string; checked: boolean
  onChange: (checked: boolean) => void; disabled?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <span className="text-sm">
        <span className="block font-medium">{label}</span>
        {description && <span className="block text-xs text-slate-400">{description}</span>}
      </span>
      <button
        type="button" role="switch" aria-checked={checked} aria-label={label}
        disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${
          checked ? 'bg-emerald-500' : 'bg-slate-700'
        }`}
      >
        <span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${checked ? 'left-6' : 'left-1'}`} />
      </button>
    </div>
  )
}
