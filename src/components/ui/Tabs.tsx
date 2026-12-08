export function Tabs<T extends string>({ tabs, value, onChange }: {
  tabs: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void
}) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto rounded-xl bg-slate-900 p-1">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-bold whitespace-nowrap ${
            value === t.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
          }`}>
          {t.label}
        </button>
      ))}
    </div>
  )
}
