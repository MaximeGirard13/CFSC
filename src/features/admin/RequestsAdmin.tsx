import { useState } from 'react'
import { Button, Card, EmptyState, Spinner } from '@/components/ui/basics'
import { Field, Select } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { useRealtimeQuery } from '@/hooks/useRealtimeQuery'
import { supabase, unwrap } from '@/lib/supabase'
import type { AccountRequestRow } from '@/types/database.types'

export function RequestsAdmin() {
  const { group } = useApp()
  const query = useRealtimeQuery<AccountRequestRow[]>(
    `requests:${group.id}`,
    () => unwrap(
      supabase.from('account_requests').select('*').eq('group_id', group.id)
        .eq('status', 'pending').order('created_at'),
    ),
    ['account_requests'],
  )

  if (query.loading) return <Spinner />
  if (!query.data?.length) return <EmptyState>Aucune demande en attente.</EmptyState>
  return (
    <>
      {query.data.map((request) => (
        <RequestCard key={request.id} request={request} onDone={query.refresh} />
      ))}
    </>
  )
}

function RequestCard({ request, onDone }: { request: AccountRequestRow; onDone: () => Promise<void> }) {
  const { roster } = useApp()
  const free = roster.players.filter((p) => !p.has_account && !p.email)
  // Propose la fiche portant le même prénom
  const guess = free.find((p) => p.first_name.toLowerCase() === request.first_name.toLowerCase())
  const [merge, setMerge] = useState(guess?.id ?? '')
  const { busy, run } = useAction()
  const complete = request.gdpr_consent_at !== null

  const act = (action: () => Promise<unknown>, success: string) =>
    void run(async () => {
      await action()
      await Promise.all([onDone(), roster.refresh()])
    }, success)

  return (
    <Card title={[request.first_name, request.last_name].filter(Boolean).join(' ') || 'Sans prénom'}>
      <p className="text-sm break-all text-slate-300">{request.email}</p>
      <p className="mb-3 text-xs text-slate-400">
        {request.position}
        {request.nickname && ` · « ${request.nickname} »`}
        {request.birth_date && ` · né(e) le ${request.birth_date.split('-').reverse().join('/')}`}
        {!complete && ' · formulaire pas encore complété'}
      </p>
      <Field label="Rattacher à">
        <Select value={merge} onChange={(e) => setMerge(e.target.value)}>
          <option value="">Créer une nouvelle fiche</option>
          {free.map((p) => <option key={p.id} value={p.id}>Fiche existante : {p.first_name}</option>)}
        </Select>
      </Field>
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" disabled={busy || !complete}
          onClick={() => act(() => unwrap(supabase.rpc('approve_account_request', {
            p_request_id: request.id, p_merge_player_id: merge || null,
          })), 'Membre validé')}>
          Valider
        </Button>
        <Button variant="danger" disabled={busy}
          onClick={() => window.confirm('Refuser cette demande ?') &&
            act(() => unwrap(supabase.rpc('reject_account_request', { p_request_id: request.id })), 'Demande refusée')}>
          Refuser
        </Button>
      </div>
    </Card>
  )
}
