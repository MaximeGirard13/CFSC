import { EmptyState, Spinner } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { useHistory } from '@/hooks/useHistory'
import { HistoryCard } from './HistoryCard'
import { JerseySummary } from './JerseySummary'

export default function HistoryTab() {
  const { group } = useApp()
  const api = useHistory(group.id)

  if (api.loading) return <Spinner />
  if (!api.history.length) return <EmptyState>Aucun match archivé pour l’instant.</EmptyState>

  return (
    <>
      <JerseySummary history={api.history} />
      {api.history.map((entry) => (
        <HistoryCard key={entry.id} entry={entry} api={api} />
      ))}
    </>
  )
}
