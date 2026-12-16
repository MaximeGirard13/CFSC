import { Download, Eraser, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Input, Toggle } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { DELETE_CONFIRMATION, deletionBlocker } from '@/domain/gdpr'
import { setPhotoEverywhere } from '@/lib/avatars'
import { supabase, unwrap } from '@/lib/supabase'
import { GdprCharter } from './GdprCharter'
import { useUpdateMe } from './useUpdateMe'

export function GdprPanel() {
  const { me, roster } = useApp()
  const { busy, update } = useUpdateMe()
  const action = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const [confirmation, setConfirmation] = useState('')
  const blocker = deletionBlocker(me, roster.players)

  const exportData = () =>
    action.run(async () => {
      const data = await unwrap(supabase.rpc('export_my_data'))
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
      const link = Object.assign(document.createElement('a'), { href: url, download: 'mes-donnees-five.json' })
      link.click()
      URL.revokeObjectURL(url)
    })

  const eraseOptional = async () => {
    if (!(await confirm({
      title: 'Effacer tes données facultatives ?',
      message: 'Surnom, photo, date de naissance, téléphone et adresse seront effacés dans tous tes groupes.',
      warning: 'C’est irréversible.',
      confirmLabel: 'Effacer',
    }))) return
    void setPhotoEverywhere(me.user_id ?? '', null)
    void update({
      nickname: null, birth_date: null, phone: null, home_address: null, home_lat: null, home_lon: null,
      share_contact_with_group: false, allow_external_geocoding: false,
    }, 'Données facultatives effacées')
  }

  const deleteAccount = () =>
    action.run(async () => {
      // Un autre groupe peut bloquer (président, dernier admin) : on vérifie avant d'effacer la photo
      const otherBlocker = await unwrap(supabase.rpc('account_deletion_blocker'))
      if (otherBlocker) throw new Error(otherBlocker)
      await setPhotoEverywhere(me.user_id ?? '', null)
      await unwrap(supabase.rpc('delete_my_account'))
      await supabase.auth.signOut({ scope: 'local' })
    })

  return (
    <>
      <GdprCharter />
      <Card title="Mes consentements">
        <Toggle label="Autoriser le géocodage externe"
          description="Envoie ton adresse à l’API Adresse (BAN), à OSRM et à OpenStreetMap pour calculer et afficher le trajet."
          checked={me.allow_external_geocoding} disabled={busy}
          onChange={(v) => void update({ allow_external_geocoding: v })} />
      </Card>
      <Card title="Mes droits">
        <div className="space-y-2">
          <Button variant="secondary" className="w-full" disabled={action.busy} onClick={exportData}>
            <Download className="size-4" /> Exporter mes données en JSON (art. 20)
          </Button>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={eraseOptional}>
            <Eraser className="size-4" /> Effacer mes données facultatives
          </Button>
        </div>
      </Card>
      <Card title="Droit à l’oubli (art. 17)" className="border-rose-900">
        {blocker ? (
          <p className="text-sm text-slate-400">{blocker}</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">
              Suppression définitive de ton compte et de tes fiches dans tous tes groupes. Dans les archives des
              matchs, ton nom devient « Joueur anonymisé ». Pour ne quitter que ce groupe, utilise « Quitter le groupe ».
            </p>
            <Field label={`Écris ${DELETE_CONFIRMATION} pour confirmer`}>
              <Input value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
            </Field>
            <Button variant="danger" className="w-full" onClick={deleteAccount}
              disabled={action.busy || confirmation !== DELETE_CONFIRMATION}>
              <Trash2 className="size-4" /> Supprimer mon compte
            </Button>
          </div>
        )}
      </Card>
      {confirmDialog}
    </>
  )
}
