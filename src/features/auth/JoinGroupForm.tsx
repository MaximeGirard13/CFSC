import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Field, Input, PositionSelect, Select } from '@/components/ui/forms'
import { useAction, useToast } from '@/components/ui/Toast'
import { supabase, unwrap } from '@/lib/supabase'
import type { PlayerPosition } from '@/types/database.types'
import { clearInviteCode, parseInviteCode } from './invite'

export type JoinInitial = {
  firstName: string; lastName: string; nickname: string; birthDate: string; position: PlayerPosition
}
type Claimable = { id: string; first_name: string; nickname: string | null }

type Props = {
  initial: JoinInitial
  initialCode: string
  /** Groupes dont la personne fait déjà partie (message adapté si elle « rejoint » l'un d'eux) */
  memberGroupIds?: string[]
  onJoined: (groupId: string) => Promise<void>
}

/** Rejoindre un groupe avec son code d'invitation (inscription directe, sans validation) */
export function JoinGroupForm({ initial, initialCode, memberGroupIds = [], onJoined }: Props) {
  const [form, setForm] = useState({ ...initial, code: initialCode, claimId: '', consent: false })
  const [claimable, setClaimable] = useState<Claimable[]>([])
  const { busy, run } = useAction()
  const toast = useToast()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  // Le champ accepte le code seul ou le lien d'invitation complet collé
  const code = parseInviteCode(form.code)
  useEffect(() => {
    set({ claimId: '' })
    setClaimable([])
    if (code.length < 8) return
    const timer = window.setTimeout(() => {
      void supabase.rpc('list_claimable_players', { p_invite_code: code }).then(({ data }) => setClaimable(data ?? []))
    }, 400)
    return () => window.clearTimeout(timer)
  }, [code])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const groupId = await unwrap(
        supabase.rpc('join_group', {
          p_invite_code: code, p_first_name: form.firstName, p_last_name: form.lastName.trim() || null,
          p_nickname: form.nickname.trim() || null, p_birth_date: form.birthDate || null,
          p_position: form.position, p_consent: form.consent, p_claim_player_id: form.claimId || null,
        }),
      )
      clearInviteCode()
      await onJoined(groupId)
      toast(memberGroupIds.includes(groupId) ? 'Tu fais déjà partie de ce groupe : il est ouvert' : 'Bienvenue dans le groupe !')
    })
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Code d’invitation" hint="Colle le lien d’invitation ou juste le code (rempli automatiquement si tu as suivi le lien).">
        <Input required autoCapitalize="none" autoCorrect="off" spellCheck={false} value={form.code} onChange={(e) => set({ code: e.target.value })} />
      </Field>
      {claimable.length > 0 && (
        <Field label="Tu es déjà dans la liste ?" hint="L’admin a déjà créé ta fiche : reprends-la pour garder ton historique.">
          <Select value={form.claimId} onChange={(e) => set({ claimId: e.target.value })}>
            <option value="">Non, créer une nouvelle fiche</option>
            {claimable.map((p) => (
              <option key={p.id} value={p.id}>{p.nickname ? `${p.first_name} « ${p.nickname} »` : p.first_name}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Prénom">
        <Input required maxLength={60} value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} />
      </Field>
      <Field label="Nom de famille">
        <Input required maxLength={60} autoComplete="family-name" value={form.lastName}
          onChange={(e) => set({ lastName: e.target.value })} />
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
      <label className="flex gap-3 text-sm text-slate-300">
        <input type="checkbox" required checked={form.consent} className="mt-1 size-5 accent-emerald-500"
          onChange={(e) => set({ consent: e.target.checked })} />
        <span>
          J’accepte que mon email et ces informations soient enregistrés et visibles des membres du groupe
          pour organiser les matchs. Je pourrai les exporter ou les effacer à tout moment.
        </span>
      </label>
      <Button type="submit" disabled={busy} className="w-full">Rejoindre le groupe</Button>
    </form>
  )
}
