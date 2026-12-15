import { FolderOpen, Search, X } from 'lucide-react'
import { useState } from 'react'
import { buttonClass, EmptyState, Spinner } from '@/components/ui/basics'
import { Input } from '@/components/ui/forms'
import { useApp } from '@/context/AppContext'
import { formatDay, localParts } from '@/domain/weeks'
import { useHistory } from '@/hooks/useHistory'
import { HistoryCard } from './HistoryCard'
import { JerseySummary } from './JerseySummary'

export default function HistoryTab() {
  const { group, timezone } = useApp()
  const api = useHistory(group.id)
  // Recherche par date (jour local AAAA-MM-JJ, vide = tous les matchs)
  const [day, setDay] = useState('')

  if (api.loading) return <Spinner />

  // Dossier de partage du club : toutes les vidéos, même celles pas encore rattachées à un match
  const folder = group.video_share_url && (
    <a href={group.video_share_url} target="_blank" rel="noopener noreferrer" className={`${buttonClass('secondary')} w-full`}>
      <FolderOpen className="size-4" /> Toutes les vidéos du club
    </a>
  )

  if (!api.history.length) {
    return <>{folder}<EmptyState>Aucun match archivé pour l’instant.</EmptyState></>
  }

  const shown = day ? api.history.filter((e) => localParts(e.played_at, timezone).day === day) : api.history

  return (
    <>
      {folder}
      <JerseySummary history={api.history} />
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input type="date" aria-label="Chercher un match par date" value={day} onChange={(e) => setDay(e.target.value)} className="pl-9" />
        </label>
        {day && (
          <button type="button" onClick={() => setDay('')}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-slate-300 ring-1 ring-slate-700 hover:bg-slate-800">
            <X aria-hidden className="size-4" /> Effacer
          </button>
        )}
      </div>
      {day && !shown.length && <EmptyState>Aucun match le {formatDay(day)}.</EmptyState>}
      {/* Le dernier match est déplié ; les autres sont repliés sous leur date (ou tous dépliés après une recherche) */}
      {shown.map((entry, i) => (
        <HistoryCard key={`${day}:${entry.id}`} entry={entry} api={api} defaultOpen={Boolean(day) || i === 0} />
      ))}
    </>
  )
}
