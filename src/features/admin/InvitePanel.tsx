import { Copy, RefreshCw, Send } from 'lucide-react'
import { Button, Card, buttonClass } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { inviteMessage, whatsappUrl } from '@/domain/whatsapp'
import { inviteLink } from '@/features/auth/invite'
import { supabase, unwrap } from '@/lib/supabase'

export function InvitePanel() {
  const { group, refreshSession } = useApp()
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const link = inviteLink(group.invite_code)
  const message = inviteMessage(group.name, link)

  const regenerate = async () => {
    if (!(await confirm({
      title: 'Générer un nouveau lien ?',
      message: 'L’ancien lien d’invitation ne fonctionnera plus.',
      confirmLabel: 'Nouveau lien',
    }))) return
    void run(async () => {
      await unwrap(supabase.rpc('regenerate_invite_code', { p_group_id: group.id }))
      await refreshSession()
    }, 'Nouveau lien généré')
  }

  return (
    <Card title="Inviter dans le groupe">
      <p className="mb-2 text-sm text-slate-400">
        Partage ce lien sur WhatsApp : toute personne qui l’ouvre et s’inscrit rejoint le groupe directement.
        S’il circule trop, génère un nouveau lien : l’ancien ne marchera plus.
      </p>
      <p className="mb-3 rounded-xl bg-slate-950 p-3 text-xs break-all text-cyan-300">{link}</p>
      <div className="flex flex-wrap gap-2">
        <a href={whatsappUrl(message)} target="_blank" rel="noreferrer" className={buttonClass('whatsapp', true)}>
          <Send className="size-4" /> WhatsApp
        </a>
        <Button small variant="secondary" disabled={busy}
          onClick={() => void run(() => navigator.clipboard.writeText(message), 'Message copié')}>
          <Copy className="size-4" /> Copier
        </Button>
        <Button small variant="ghost" disabled={busy} onClick={regenerate}>
          <RefreshCw className="size-4" /> Nouveau lien
        </Button>
      </div>
      {confirmDialog}
    </Card>
  )
}
