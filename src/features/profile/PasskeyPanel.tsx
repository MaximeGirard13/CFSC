import { Fingerprint, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { formatShortDate } from '@/domain/weeks'
import {
  deletePasskey, listPasskeys, passkeyOnThisDevice, passkeysSupported, registerPasskey,
} from '@/lib/passkeys'

type Passkey = { id: string; friendly_name?: string; created_at: string }

/** Activer la connexion par empreinte digitale / Face ID sur cet appareil */
export function PasskeyPanel() {
  const { timezone } = useApp()
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null)
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()

  const load = useCallback(() => {
    listPasskeys().then(setPasskeys, () => setPasskeys([]))
  }, [])
  useEffect(load, [load])

  if (!passkeysSupported()) return null

  const add = async () => {
    if (await run(registerPasskey, 'Empreinte activée sur cet appareil')) load()
  }
  const remove = async (passkey: Passkey) => {
    if (!(await confirm({
      title: 'Supprimer cet appareil ?',
      message: <>« {passkey.friendly_name ?? 'cet appareil'} » ne pourra plus te connecter par empreinte ou Face ID.</>,
      confirmLabel: 'Supprimer',
    }))) return
    if (await run(() => deletePasskey(passkey.id), 'Appareil supprimé')) load()
  }

  return (
    <Card title="Empreinte digitale / Face ID">
      <p className="mb-3 text-sm text-slate-300">
        Connecte-toi sans mot de passe grâce au déverrouillage de ton téléphone ou de ton ordinateur.
        Ton empreinte ne quitte jamais ton appareil.
      </p>
      {passkeys && passkeys.length > 0 && (
        <ul className="mb-3 space-y-2">
          {passkeys.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-xl bg-slate-800 px-3 py-2 text-sm">
              <Fingerprint className="size-4 text-emerald-400" />
              <span className="flex-1">
                {p.friendly_name ?? 'Appareil'}
                <span className="block text-xs text-slate-400">ajouté le {formatShortDate(p.created_at, timezone)}</span>
              </span>
              <button type="button" aria-label="Supprimer" disabled={busy} onClick={() => void remove(p)}
                className="rounded-lg p-2 text-slate-400 hover:text-red-400">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {passkeyOnThisDevice() ? (
        <p className="text-sm font-semibold text-emerald-400">Empreinte déjà activée sur cet appareil</p>
      ) : (
        <Button variant="secondary" disabled={busy} onClick={() => void add()}>
          <Fingerprint className="size-4" /> Activer sur cet appareil
        </Button>
      )}
      {confirmDialog}
    </Card>
  )
}
