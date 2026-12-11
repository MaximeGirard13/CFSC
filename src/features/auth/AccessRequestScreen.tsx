import { Clock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input, PositionSelect } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { supabase, unwrap } from '@/lib/supabase'
import type { AccountRequestRow, PlayerPosition } from '@/types/database.types'
import { AuthLayout } from './AuthLayout'
import { readInviteCode } from './invite'

type Props = { request: AccountRequestRow | undefined; email: string; onSubmitted: () => Promise<void> }

/** Compte inconnu : formulaire de demande, puis écran d'attente. Aucune donnée du groupe n'est lue. */
export function AccessRequestScreen({ request, email, onSubmitted }: Props) {
  const waiting = request?.status === 'pending' && request.gdpr_consent_at !== null
  const rejected = request?.status === 'rejected'
  const [editing, setEditing] = useState(false)

  return (
    <AuthLayout title={email}>
      {rejected ? (
        <Card title="Demande refusée">
          <p className="text-sm text-slate-300">Un administrateur a refusé ta demande. Contacte-le si c’est une erreur.</p>
        </Card>
      ) : waiting && !editing ? (
        <Card title={<><Clock className="size-5 text-amber-300" /> Demande en attente</>}>
          <p className="text-sm text-slate-300">Demande en attente de validation par un administrateur.</p>
          <div className="mt-3 flex gap-2">
            <Button small onClick={() => void onSubmitted()}>Actualiser</Button>
            <Button small variant="ghost" onClick={() => setEditing(true)}>Modifier ma demande</Button>
          </div>
        </Card>
      ) : (
        <RequestForm request={request} onSubmitted={async () => { setEditing(false); await onSubmitted() }} />
      )}
      <Button variant="ghost" onClick={() => void supabase.auth.signOut()}>Se déconnecter</Button>
    </AuthLayout>
  )
}

function RequestForm({ request, onSubmitted }: { request?: AccountRequestRow; onSubmitted: () => Promise<void> }) {
  const [form, setForm] = useState({
    code: readInviteCode() ?? '',
    firstName: request?.first_name ?? '',
    lastName: request?.last_name ?? '',
    nickname: request?.nickname ?? '',
    birthDate: request?.birth_date ?? '',
    position: (request?.position ?? 'Polyvalent') as PlayerPosition,
    consent: false,
  })
  const { busy, run } = useAction()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      await unwrap(
        supabase.rpc('submit_access_request', {
          p_invite_code: form.code || null, p_first_name: form.firstName, p_nickname: form.nickname,
          p_birth_date: form.birthDate || null, p_position: form.position, p_consent: form.consent,
          p_last_name: form.lastName.trim() || null,
        }),
      )
      await onSubmitted()
    }, 'Demande envoyée')
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-slate-300">Présente-toi pour que l’administrateur puisse te valider.</p>
      <Field label="Prénom">
        <Input required maxLength={60} value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} />
      </Field>
      <Field label="Nom de famille">
        <Input required maxLength={60} autoComplete="family-name" value={form.lastName} onChange={(e) => set({ lastName: e.target.value })} />
      </Field>
      <Field label="Surnom (facultatif)">
        <Input maxLength={40} value={form.nickname} onChange={(e) => set({ nickname: e.target.value })} />
      </Field>
      <Field label="Date de naissance (facultative)">
        <Input type="date" value={form.birthDate} onChange={(e) => set({ birthDate: e.target.value })} />
      </Field>
      <Field label="Poste">
        <PositionSelect value={form.position} onChange={(e) => set({ position: e.target.value as PlayerPosition })} />
      </Field>
      <Field label="Code d’invitation" hint="Rempli automatiquement si tu as suivi le lien d’invitation.">
        <Input value={form.code} onChange={(e) => set({ code: e.target.value })} />
      </Field>
      <label className="flex gap-3 text-sm text-slate-300">
        <input type="checkbox" required checked={form.consent} className="mt-1 size-5 accent-emerald-500"
          onChange={(e) => set({ consent: e.target.checked })} />
        <span>
          J’accepte que mon email et ces informations soient enregistrés pour organiser les matchs du groupe.
          Je pourrai les exporter ou les effacer à tout moment.
        </span>
      </label>
      <Button type="submit" disabled={busy} className="w-full">Envoyer ma demande</Button>
    </form>
  )
}
