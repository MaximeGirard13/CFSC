import { BellRing } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/basics'
import { Modal } from '@/components/ui/Modal'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { nextReminderAt } from '@/domain/availability'
import { formatTime } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchRow } from '@/types/database.types'

/**
 * Admins : renvoyer une notification à ceux qui n'ont pas encore donné leur dispo.
 * Le serveur (remind_availability) revérifie tout : admin, destinataires, un rappel toutes les 3 h.
 */
export function AvailabilityReminder({ match, targets }: { match: MatchRow; targets: string[] }) {
  const { roster, week, timezone } = useApp()
  const { busy, run } = useAction()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const next = nextReminderAt(match, week.now)
  const count = targets.length

  const send = () =>
    run(async () => {
      const result = await unwrap(supabase.rpc('remind_availability', { p_match_id: match.id }))
      setConfirming(false)
      toast(result.recipients
        ? `Rappel envoyé à ${result.recipients} joueur${result.recipients > 1 ? 's' : ''}`
        : 'Tout le monde a déjà répondu')
      await week.refresh()
    })

  const hint = next
    ? `Dernier rappel à ${formatTime(match.availability_reminded_at!, timezone)}. Prochain possible à ${formatTime(next.toISOString(), timezone)}.`
    : count === 0
      ? 'Tout le monde a répondu.'
      : `${count} joueur${count > 1 ? 's n’ont' : ' n’a'} pas encore répondu.`

  return (
    <div className="space-y-1">
      <Button variant="secondary" className="w-full" disabled={busy || Boolean(next) || count === 0}
        onClick={() => setConfirming(true)}>
        <BellRing className="size-4" /> Relancer ceux qui n’ont pas répondu
      </Button>
      <p className="text-center text-xs text-slate-400">{hint}</p>
      {confirming && (
        <Modal title="Envoyer un rappel ?" onClose={() => setConfirming(false)}>
          <p className="text-sm">
            Une notification « Donne ta dispo » partira vers {count === 1 ? 'ce joueur' : `ces ${count} joueurs`} :
          </p>
          <p className="text-sm font-semibold">{targets.map((id) => roster.nameOf(id)).join(', ')}</p>
          <p className="text-sm text-slate-400">
            Seuls ceux qui ont activé les notifications « dispos » la recevront. Un seul rappel possible toutes les 3 heures.
          </p>
          <Button className="w-full" disabled={busy} onClick={send}>Envoyer le rappel</Button>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={() => setConfirming(false)}>
            Annuler
          </Button>
        </Modal>
      )}
    </div>
  )
}
