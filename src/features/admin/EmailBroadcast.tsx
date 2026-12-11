import { Mail } from 'lucide-react'
import { useState } from 'react'
import { Card, buttonClass } from '@/components/ui/basics'
import { Select } from '@/components/ui/forms'
import { useApp } from '@/context/AppContext'
import { formatLongDate, formatTime } from '@/domain/weeks'
import { NOTIFICATION_LABELS } from '@/hooks/useNotifications'
import { useRealtimeQuery } from '@/hooks/useRealtimeQuery'
import { supabase, unwrap } from '@/lib/supabase'
import { mailtoBcc } from '@/services/notifier'
import type { NotificationType, PlayerRow } from '@/types/database.types'

/** Prépare un email groupé (copie cachée) aux membres qui ont choisi ce canal */
export function EmailBroadcast() {
  const { group, week, timezone } = useApp()
  const [type, setType] = useState<NotificationType>('selection_published')
  const { data } = useRealtimeQuery<PlayerRow[]>(
    `emails:${group.id}`,
    () => unwrap(supabase.from('players').select('*').eq('group_id', group.id).is('deleted_at', null)),
    ['players'],
  )
  const emails = (data ?? []).flatMap((p) => (p.email && p.notification_prefs[type]?.email ? [p.email] : []))
  const match = week.match
  const when = match
    ? `${formatLongDate(match.scheduled_at, timezone)} à ${formatTime(match.scheduled_at, timezone)}`
    : ''
  const body = `Bonjour,\n\n${NOTIFICATION_LABELS[type]} — match du ${when}.\n${window.location.origin}\n`

  return (
    <Card title="Prévenir par email">
      <Select aria-label="Sujet" value={type} onChange={(e) => setType(e.target.value as NotificationType)}>
        {Object.entries(NOTIFICATION_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Select>
      <p className="my-2 text-xs text-slate-400">{emails.length} destinataire(s) en copie cachée.</p>
      {emails.length > 0 && (
        <a className={buttonClass('secondary')} href={mailtoBcc(emails, `${group.name} — ${NOTIFICATION_LABELS[type]}`, body)}>
          <Mail className="size-4" /> Préparer l’email
        </a>
      )}
    </Card>
  )
}
