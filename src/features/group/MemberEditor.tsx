import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Field, Input, PositionSelect, Toggle } from '@/components/ui/forms'
import { Modal } from '@/components/ui/Modal'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { removeAvatarFile } from '@/lib/avatars'
import { supabase, unwrap } from '@/lib/supabase'
import type { DirectoryRow, PlayerPosition } from '@/types/database.types'

/** Création / modification d'une fiche par un administrateur */
export function MemberEditor({ playerId, onClose }: { playerId: string | null; onClose: () => void }) {
  const { group, roster, refreshSession } = useApp()
  const player: DirectoryRow | undefined = playerId ? roster.byId.get(playerId) : undefined
  const [form, setForm] = useState({
    first_name: player?.first_name ?? '',
    last_name: player?.last_name ?? '',
    nickname: player?.nickname ?? '',
    email: player?.email ?? '',
    position: (player?.position ?? 'Polyvalent') as PlayerPosition,
    birth_date: player?.birth_date ?? '',
    is_admin: player?.is_admin ?? false,
    is_injured: player?.is_injured ?? false,
    injured_until: player?.injured_until ?? '',
    is_long_absent: player?.is_long_absent ?? false,
    long_absent_until: player?.long_absent_until ?? '',
  })
  const [reason, setReason] = useState('')
  const { busy, run } = useAction()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const locked = player?.is_protected_default ?? false

  const done = async (ok: boolean) => {
    if (!ok) return
    await Promise.all([roster.refresh(), refreshSession()])
    onClose()
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const values = {
      ...form,
      last_name: form.last_name.trim() || null,
      nickname: form.nickname.trim() || null,
      email: form.email.trim() || null,
      birth_date: form.birth_date || null,
      injured_until: form.injured_until || null,
      long_absent_until: form.long_absent_until || null,
    }
    await done(await run(
      () => unwrap(
        player
          ? supabase.from('players').update(values).eq('id', player.id)
          : supabase.from('players').insert({ ...values, group_id: group.id }),
      ),
      'Fiche enregistrée',
    ))
  }

  const remove = async () => {
    if (!player || !window.confirm(`Retirer ${player.first_name} du groupe ?`)) return
    await removeAvatarFile(player.avatar_path)
    await done(await run(
      () => unwrap(supabase.rpc('remove_player', { p_player_id: player.id, p_reason: reason })),
      'Joueur retiré',
    ))
  }

  return (
    <Modal title={player ? `Modifier ${player.first_name}` : 'Nouveau joueur'} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Prénom">
          <Input required maxLength={60} value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />
        </Field>
        <Field label="Nom de famille (facultatif)">
          <Input maxLength={60} autoComplete="family-name" value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />
        </Field>
        <Field label="Surnom">
          <Input maxLength={40} value={form.nickname} onChange={(e) => set({ nickname: e.target.value })} />
        </Field>
        <Field label="Email (facultatif)" hint={locked ? 'Verrouillé pour l’administrateur principal.' : 'Permet à la personne de se connecter à cette fiche.'}>
          <Input type="email" disabled={locked} value={form.email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
        <Field label="Poste">
          <PositionSelect value={form.position} onChange={(e) => set({ position: e.target.value as PlayerPosition })} />
        </Field>
        <Field label="Date de naissance">
          <Input type="date" value={form.birth_date} onChange={(e) => set({ birth_date: e.target.value })} />
        </Field>
        <Toggle label="Administrateur" checked={form.is_admin} disabled={locked} onChange={(v) => set({ is_admin: v })} />
        <Toggle label="Blessé" checked={form.is_injured} onChange={(v) => set({ is_injured: v })} />
        {form.is_injured && (
          <Field label="Retour estimé (facultatif)">
            <Input type="date" value={form.injured_until} onChange={(e) => set({ injured_until: e.target.value })} />
          </Field>
        )}
        <Toggle label="Absent longue durée" checked={form.is_long_absent} onChange={(v) => set({ is_long_absent: v })} />
        {form.is_long_absent && (
          <Field label="Jusqu’au (facultatif)">
            <Input type="date" value={form.long_absent_until} onChange={(e) => set({ long_absent_until: e.target.value })} />
          </Field>
        )}
        <Button type="submit" disabled={busy} className="w-full">Enregistrer</Button>
      </form>

      {player && !locked && (
        <div className="space-y-2 border-t border-slate-800 pt-3">
          <Field label="Motif de suppression">
            <Input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button variant="danger" disabled={busy || !reason.trim()} onClick={remove} className="w-full">
            Retirer du groupe
          </Button>
        </div>
      )}
    </Modal>
  )
}
