import { FolderOpen } from 'lucide-react'
import { buttonClass, EmptyState, Spinner } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { useHistory } from '@/hooks/useHistory'
import { HistoryCard } from './HistoryCard'
import { JerseySummary } from './JerseySummary'

export default function HistoryTab() {
  const { group } = useApp()
  const api = useHistory(group.id)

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

  return (
    <>
      {folder}
      <JerseySummary history={api.history} />
      {api.history.map((entry) => (
        <HistoryCard key={entry.id} entry={entry} api={api} />
      ))}
    </>
  )
}
