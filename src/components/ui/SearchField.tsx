import { Search, X } from 'lucide-react'

/** Champ de recherche avec loupe, croix pour effacer et Échap pour vider */
export function SearchField({ id, label, value, onChange }: {
  id: string; label: string; value: string; onChange: (value: string) => void
}) {
  return (
    <div role="search" className="relative mb-1">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
      <input
        id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') onChange('') }}
        placeholder={label} autoComplete="off" enterKeyHint="search"
        className="min-h-10 w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value.trim() !== '' && (
        <button type="button" aria-label="Effacer la recherche" onClick={() => onChange('')}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full p-2 text-slate-400 hover:bg-slate-800">
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}
