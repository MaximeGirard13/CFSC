import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { canDeleteGroup, confirmsGroupName, deletionScheduled } from '@/domain/groupDeletion'
import { formatLongDate } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'

/**
 * Supprimer le groupe (migration 052), pour le président et l'administrateur principal seulement.
 * Délai de 30 jours : le groupe est gelé, les membres sont prévenus, et on peut encore annuler.
 */
export function DeleteGroupCard() {
  const { me, group, timezone, refreshSession } = useApp()
  const [typed, setTyped] = useState('')
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  if (!canDeleteGroup(me)) return null

  if (deletionScheduled(group)) {
    const cancel = async () => {
      const ok = await run(
        () => unwrap(supabase.rpc('cancel_group_deletion', { p_group_id: group.id })),
        'Suppression annulée',
      )
      if (ok) await refreshSession()
    }
    return (
      <Card title="Zone de danger : supprimer le groupe">
        <p className="mb-3 text-sm text-rose-200">
          Suppression prévue le {formatLongDate(group.deletion_scheduled_for!, timezone)}. Tu peux encore l’annuler
          jusque-là : tout redeviendra normal.
        </p>
        <Button variant="secondary" disabled={busy} onClick={() => void cancel()} className="w-full">
          Annuler la suppression
        </Button>
      </Card>
    )
  }

  const request = async () => {
    if (!(await confirm({
      title: `Supprimer « ${group.name} » ?`,
      message: 'Le groupe sera gelé tout de suite et chaque membre recevra une notification. '
        + 'Dans 30 jours, tout sera effacé définitivement : membres, matchs, dispos, compos, votes, historique, '
        + 'vidéos et photos. Le compte d’un membre qui ne fait partie d’aucun autre groupe sera supprimé aussi.',
      warning: 'Tu pourras annuler pendant ces 30 jours, mais plus après.',
      confirmLabel: 'Supprimer dans 30 jours',
    }))) return
    const ok = await run(
      () => unwrap(supabase.rpc('request_group_deletion', { p_group_id: group.id, p_confirm_name: typed })),
      'Suppression prévue dans 30 jours',
    )
    if (ok) {
      setTyped('')
      await refreshSession()
    }
  }

  return (
    <Card title="Zone de danger : supprimer le groupe">
      <p className="mb-3 flex gap-2 text-sm text-slate-300">
        <Trash2 className="mt-0.5 size-4 shrink-0 text-rose-400" aria-hidden />
        Réservé au président et à l’administrateur principal. Le groupe est effacé 30 jours après la demande ;
        d’ici là, il est gelé et la suppression peut être annulée.
      </p>
      <Field label={`Pour confirmer, tape le nom du groupe : ${group.name}`}>
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      </Field>
      <Button variant="danger" disabled={busy || !confirmsGroupName(typed, group.name)}
        onClick={() => void request()} className="mt-3 w-full">
        Supprimer le groupe
      </Button>
      {confirmDialog}
    </Card>
  )
}
