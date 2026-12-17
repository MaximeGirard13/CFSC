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
/** Choix « Je ne suis pas dans la liste » (pas de fiche préparée à reprendre) */
const NEW_FICHE = 'new'

type Claimable = {
  id: string; first_name: string; nickname: string | null; position: PlayerPosition
  has_last_name: boolean; has_birth_date: boolean
}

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
  // Fiche préparée par l'admin : ce qu'il a rempli est gardé, on ne demande que ce qui manque
  const claim = claimable.find((p) => p.id === form.claimId) ?? null
  // S'il existe des fiches à reprendre, le joueur doit choisir lui-même (pas de « nouvelle fiche » par défaut).
  // Sans fiche préparée, la question n'apparaît pas et l'inscription reste directe.
  const mustChoose = claimable.length > 0 && form.claimId === ''
  const hasProfile = memberGroupIds.length > 0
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
          p_invite_code: code, p_first_name: claim?.first_name ?? form.firstName,
          p_last_name: claim?.has_last_name ? null : form.lastName.trim() || null,
          p_nickname: claim?.nickname ? null : form.nickname.trim() || null,
          p_birth_date: claim?.has_birth_date ? null : form.birthDate || null,
          p_position: claim?.position ?? form.position, p_consent: form.consent, p_claim_player_id: claim?.id ?? null,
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
        <Field label="Tu es déjà dans la liste ?"
          hint="L’admin a peut-être déjà créé ta fiche : si ton nom y est, choisis-le pour garder ton historique. Sinon, choisis « Je ne suis pas dans la liste ».">
          <Select required value={form.claimId} onChange={(e) => set({ claimId: e.target.value })}>
            <option value="" disabled>Choisis ta fiche…</option>
            {claimable.map((p) => (
              <option key={p.id} value={p.id}>{p.nickname ? `${p.first_name} « ${p.nickname} »` : p.first_name}</option>
            ))}
            <option value={NEW_FICHE}>Je ne suis pas dans la liste, créer ma fiche</option>
          </Select>
        </Field>
      )}
      {!mustChoose && (
        <>
          {claim && <ClaimSummary claim={claim} hasProfile={hasProfile} />}
          {!claim && (
            <Field label="Prénom">
              <Input required maxLength={60} value={form.firstName} onChange={(e) => set({ firstName: e.target.value })} />
            </Field>
          )}
          {!claim?.has_last_name && (
            <Field label="Nom de famille">
              <Input required maxLength={60} autoComplete="family-name" value={form.lastName}
                onChange={(e) => set({ lastName: e.target.value })} />
            </Field>
          )}
          {!claim?.nickname && (
            <Field label="Surnom (facultatif)">
              <Input maxLength={40} value={form.nickname} onChange={(e) => set({ nickname: e.target.value })} />
            </Field>
          )}
          {!claim?.has_birth_date && (
            <Field label="Date de naissance (facultative)">
              <Input type="date" value={form.birthDate} onChange={(e) => set({ birthDate: e.target.value })} />
            </Field>
          )}
          {!claim && (
            <Field label="Poste">
              <PositionSelect value={form.position} onChange={(e) => set({ position: e.target.value as PlayerPosition })} />
            </Field>
          )}
          <label className="flex gap-3 text-sm text-slate-300">
            <input type="checkbox" required checked={form.consent} className="mt-1 size-5 accent-emerald-500"
              onChange={(e) => set({ consent: e.target.checked })} />
            <span>
              J’accepte que mon email et ces informations soient enregistrés et visibles des membres du groupe
              pour organiser les matchs. Je pourrai les exporter ou les effacer à tout moment.
            </span>
          </label>
          <Button type="submit" disabled={busy} className="w-full">Rejoindre le groupe</Button>
        </>
      )}
    </form>
  )
}

/** Ce que l'admin a déjà rempli sur la fiche reprise (nom et date de naissance ne sont pas dévoilés) */
function ClaimSummary({ claim, hasProfile }: { claim: Claimable; hasProfile: boolean }) {
  const kept = [
    `prénom ${claim.first_name}`,
    claim.nickname && `surnom « ${claim.nickname} »`,
    claim.has_last_name && 'nom de famille',
    claim.has_birth_date && 'date de naissance',
    `poste ${claim.position}`,
  ].filter(Boolean).join(', ')
  return (
    <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-slate-200">
      {hasProfile
        ? `Ton profil actuel est gardé. Ce que l’admin a rempli sur cette fiche (${kept}) complète les champs vides.`
        : `Déjà rempli par l’admin et gardé : ${kept}.`}
      {' '}Tu pourras tout modifier ensuite dans Mon compte.
    </p>
  )
}
