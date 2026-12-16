import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Input, PositionSelect, Toggle } from '@/components/ui/forms'
import { HelpToggle } from '@/components/ui/HelpToggle'
import { Modal } from '@/components/ui/Modal'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { splitProfilePatch } from '@/domain/profile'
import { canManagePresident, findPresident, presidentTitle } from '@/domain/president'
import { removeAvatarFile } from '@/lib/avatars'
import { supabase, unwrap } from '@/lib/supabase'
import type { DirectoryRow, PlayerPosition } from '@/types/database.types'

/** Création / modification d'une fiche par un administrateur */
export function MemberEditor({ playerId, onClose }: { playerId: string | null; onClose: () => void }) {
  const { group, me, roster, refreshSession } = useApp()
  const player: DirectoryRow | undefined = playerId ? roster.byId.get(playerId) : undefined
  const [form, setForm] = useState({
    first_name: player?.first_name ?? '',
    last_name: player?.last_name ?? '',
    nickname: player?.nickname ?? '',
    email: player?.email ?? '',
    position: (player?.position ?? 'Polyvalent') as PlayerPosition,
    birth_date: player?.birth_date ?? '',
    is_admin: player?.is_admin ?? false,
    is_long_absent: player?.is_long_absent ?? false,
    long_absent_until: player?.long_absent_until ?? '',
    is_president: player?.is_president ?? false,
  })
  const [reason, setReason] = useState('')
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const locked = player?.is_protected_default ?? false
  const title = presidentTitle(group)
  const president = findPresident(roster.players)
  // Colonne absente tant que la migration 041 n'est pas lancée : on n'affiche pas l'option
  // et seuls le président et l'administrateur principal peuvent changer le titre (048)
  const presidentReady = roster.players.some((p) => 'is_president' in p) && canManagePresident(me)

  const done = async (ok: boolean) => {
    if (!ok) return
    await Promise.all([roster.refresh(), refreshSession()])
    onClose()
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const { is_president, ...fields } = form
    const values = {
      ...fields,
      last_name: form.last_name.trim() || null,
      nickname: form.nickname.trim() || null,
      email: form.email.trim() || null,
      birth_date: form.birth_date || null,
      long_absent_until: form.long_absent_until || null,
    }
    await done(await run(async () => {
      if (player) {
        // Profil commun : prénom, nom, surnom, poste, naissance, absence s'appliquent dans tous ses groupes
        const { profile, group: local } = splitProfilePatch(values)
        await unwrap(supabase.rpc('update_profile', { p_player_id: player.id, p_profile: profile }))
        await unwrap(supabase.from('players').update(local).eq('id', player.id))
      } else {
        await unwrap(supabase.from('players').insert({ ...values, group_id: group.id }))
      }
      // Le titre ne passe que par la fonction dédiée (une seule personne, contrôlée par la base)
      // Obligatoire (049) : on ne peut que le donner à quelqu'un, jamais le retirer
      if (player && is_president && !player.is_president) {
        await unwrap(supabase.rpc('set_president', { p_group_id: group.id, p_player_id: player.id }))
      }
    }, 'Fiche enregistrée'))
  }

  const remove = async () => {
    if (!player || !(await confirm({
      title: `Retirer ${player.first_name} du groupe ?`,
      message: 'Il ou elle n’aura plus accès au groupe. Son nom reste dans l’historique des matchs.',
      confirmLabel: 'Retirer',
    }))) return
    await removeAvatarFile(player.avatar_path)
    await done(await run(
      () => unwrap(supabase.rpc('remove_player', { p_player_id: player.id, p_reason: reason })),
      'Joueur retiré',
    ))
  }

  return (
    <Modal title={player ? `Modifier ${player.first_name}` : 'Nouveau joueur'} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        {player && (
          <HelpToggle label="Fiche commune à tous ses groupes">
            <p>
              Le profil d’un membre est le même dans tous ses groupes : prénom, nom, surnom, poste, date de naissance
              et absence longue durée modifiés ici changent partout. L’email de connexion et le rôle d’administrateur
              restent propres à ce groupe.
            </p>
          </HelpToggle>
        )}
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
        {player && presidentReady && (
          <Toggle label={title}
            description={player.is_president
              ? 'Titre obligatoire : pour le changer, coche-le sur la fiche du nouveau président.'
              : form.is_president && president
                ? `Une seule personne : ${president.first_name} perdra le titre.`
                : 'Une seule personne dans le groupe. Elle pourra le transmettre elle-même depuis Mon compte.'}
            checked={form.is_president} disabled={player.is_president}
            onChange={(v) => set({ is_president: v })} />
        )}
        {player?.is_injured && (
          <p className="text-xs text-amber-300">Blessure déclarée par le joueur : lui seul peut la modifier.</p>
        )}
        <Toggle label="Absent longue durée (blessure, voyage…)" checked={form.is_long_absent} onChange={(v) => set({ is_long_absent: v })} />
        {form.is_long_absent && (
          <Field label="Jusqu’au (facultatif)">
            <Input type="date" value={form.long_absent_until} onChange={(e) => set({ long_absent_until: e.target.value })} />
          </Field>
        )}
        <Button type="submit" disabled={busy} className="w-full">Enregistrer</Button>
      </form>

      {player && !locked && player.is_president && (
        <p className="border-t border-slate-800 pt-3 text-xs text-slate-400">
          {player.first_name} est {title} : on ne peut pas le retirer du groupe tant qu’il n’a pas transmis son titre.
        </p>
      )}
      {player && !locked && !player.is_president && player.id === me.id && (
        <p className="border-t border-slate-800 pt-3 text-xs text-slate-400">
          Pour partir toi-même, utilise « Quitter le groupe » dans Mon compte › Données &amp; RGPD.
        </p>
      )}
      {player && !locked && !player.is_president && player.id !== me.id && (
        <div className="space-y-2 border-t border-slate-800 pt-3">
          <Field label="Motif de suppression">
            <Input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button variant="danger" disabled={busy || !reason.trim()} onClick={remove} className="w-full">
            Retirer du groupe
          </Button>
        </div>
      )}
      {confirmDialog}
    </Modal>
  )
}
