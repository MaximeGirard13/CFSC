import { Button, Card } from '@/components/ui/basics'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { useRealtimeQuery } from '@/hooks/useRealtimeQuery'
import { removeOrphanAvatars } from '@/lib/avatars'
import { supabase, unwrap } from '@/lib/supabase'
import type { AuditLogRow, PlayerRow } from '@/types/database.types'

const ACTIONS: Record<string, string> = {
  request_approved: 'Demande validée',
  request_rejected: 'Demande refusée',
  player_removed: 'Joueur retiré',
  player_anonymized: 'Compte anonymisé',
  admin_granted: 'Droits admin accordés',
  admin_revoked: 'Droits admin retirés',
  purge: 'Purge des données',
}

export function GdprDashboard() {
  const { group } = useApp()
  const { busy, run } = useAction()
  const toast = useToast()
  const query = useRealtimeQuery(
    `gdpr:${group.id}`,
    async () => {
      const logs: AuditLogRow[] = await unwrap(
        supabase.from('gdpr_audit_logs').select('*').eq('group_id', group.id)
          .order('created_at', { ascending: false }).limit(100),
      )
      const players: PlayerRow[] = await unwrap(
        supabase.from('players').select('*').eq('group_id', group.id).is('deleted_at', null),
      )
      return { logs, players }
    },
    ['players', 'account_requests'],
  )
  const players = query.data?.players ?? []
  const stats = [
    ['Fiches actives', players.length],
    ['Avec compte', players.filter((p) => p.user_id).length],
    ['Consentement recueilli', players.filter((p) => p.gdpr_consent_at).length],
    ['Email partagé', players.filter((p) => p.share_contact_with_group).length],
    ['Géocodage autorisé', players.filter((p) => p.allow_external_geocoding).length],
  ] as const

  const purge = () =>
    run(async () => {
      const result = await unwrap(supabase.rpc('purge_gdpr_data', { p_group_id: group.id }))
      const photos = await removeOrphanAvatars(group.id, players.map((p) => p.avatar_path))
      toast(`Purge : ${result.requests} demande(s), ${result.logs} entrée(s) du journal, ${photos} photo(s) orpheline(s)`)
      await query.refresh()
    })

  return (
    <>
      <Card title="Tableau de bord RGPD">
        <dl className="space-y-1 text-sm">
          {stats.map(([label, value]) => (
            <div key={label} className="flex justify-between">
              <dt className="text-slate-400">{label}</dt>
              <dd className="font-bold">{value}</dd>
            </div>
          ))}
        </dl>
        <Button variant="secondary" className="mt-3 w-full" disabled={busy} onClick={purge}>
          Purger maintenant (aussi fait chaque nuit) et effacer les photos orphelines
        </Button>
      </Card>
      <Card title="Journal d’audit (pseudonymisé)">
        {!query.data?.logs.length && <p className="text-sm text-slate-400">Aucune entrée.</p>}
        <ul className="divide-y divide-slate-800 text-xs">
          {query.data?.logs.map((log) => (
            <li key={log.id} className="py-2">
              <p className="font-semibold">{ACTIONS[log.action] ?? log.action}</p>
              <p className="text-slate-500">
                {new Date(log.created_at).toLocaleString('fr-FR')} · par {log.actor_hash ?? 'système'}
                {log.target_hash && ` · cible ${log.target_hash}`}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
