import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { leaveBlocker } from '@/domain/gdpr'
import { removeAvatarFile } from '@/lib/avatars'
import { supabase, unwrap } from '@/lib/supabase'

/**
 * Quitter le groupe ouvert (migrations 055-056) : le prénom et les votes restent pour les matchs passés,
 * le reste de la fiche et l'à-venir sont effacés. La personne passe ensuite sur son autre groupe,
 * ou son compte est supprimé si c'était le dernier.
 */
export function LeaveGroupCard() {
  const { me, group, groups, roster, selectGroup, refreshSession } = useApp()
  const navigate = useNavigate()
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const blocker = leaveBlocker(me, roster.players)
  const next = groups.find((g) => g.id !== group.id)

  const leave = async () => {
    if (!(await confirm({
      title: `Quitter « ${group.name} » ?`,
      message: 'Tu ne verras plus rien de ce groupe. Tes dispos et ta place dans Les 10 à venir sont retirées, '
        + 'tes contacts, ton adresse, ta photo, ton nom de famille et ton surnom effacés. Pour les matchs passés, '
        + 'ton prénom et tes votes restent dans l’historique. Les administrateurs sont prévenus.',
      warning: next
        ? `Ton compte est gardé : tu passeras sur « ${next.name} ». Pour revenir, il faudra un nouveau lien d’invitation.`
        : 'C’est ton seul groupe : ton compte de connexion sera supprimé aussi. C’est irréversible.',
      confirmLabel: 'Quitter le groupe',
    }))) return
    const ok = await run(async () => {
      await removeAvatarFile(me.avatar_path)
      await unwrap(supabase.rpc('leave_group', { p_group_id: group.id }))
    }, `Tu as quitté « ${group.name} »`)
    if (!ok) return
    if (next) {
      navigate('/', { replace: true })
      selectGroup(next.id)
      await refreshSession()
    } else {
      await supabase.auth.signOut({ scope: 'local' })
    }
  }

  return (
    <Card title="Quitter le groupe">
      {blocker ? (
        <p className="text-sm text-slate-400">{blocker}</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-300">
            Tu quittes « {group.name} » seulement
            {next ? ' : tes autres groupes et ton compte restent.' : '. C’est ton seul groupe : ton compte sera supprimé.'}
          </p>
          <Button variant="danger" className="w-full" disabled={busy} onClick={() => void leave()}>
            <LogOut className="size-4" /> Quitter ce groupe
          </Button>
        </div>
      )}
      {confirmDialog}
    </Card>
  )
}
