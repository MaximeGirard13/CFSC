import type { countStatuses } from '@/domain/availability'

export function StatusCounters({ counts, past }: { counts: ReturnType<typeof countStatuses>; past: boolean }) {
  const items = [
    { label: 'Disponibles', value: counts.available, color: 'text-emerald-400' },
    { label: 'Indisponibles', value: counts.unavailable, color: 'text-rose-400' },
    { label: 'Absents / Blessés', value: counts.absent, color: 'text-amber-400' },
    { label: past ? 'Non répondu' : 'Sans statut', value: counts.none, color: 'text-slate-300' },
  ]
  return (
    <dl className="grid grid-cols-4 gap-2">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse items-center rounded-2xl bg-slate-900 p-2">
          <dt className="text-center text-[10px] leading-tight text-slate-400">{item.label}</dt>
          <dd className={`text-2xl font-black ${item.color}`}>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
