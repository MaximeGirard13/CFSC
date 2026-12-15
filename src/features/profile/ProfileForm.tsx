import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Field, Input, PositionSelect, Toggle } from '@/components/ui/forms'
import { useApp } from '@/context/AppContext'
import { ageOn } from '@/domain/birthdays'
import { localParts } from '@/domain/weeks'
import { AddressAutocomplete } from '@/features/route-weather/AddressAutocomplete'
import type { PlayerPosition } from '@/types/database.types'
import { ProfilePhoto } from './ProfilePhoto'
import { useUpdateMe } from './useUpdateMe'

export function ProfileForm() {
  const { me, week, timezone } = useApp()
  const { busy, update } = useUpdateMe()
  const [confirm, confirmDialog] = useConfirm()
  const [form, setForm] = useState({
    first_name: me.first_name,
    last_name: me.last_name ?? '',
    nickname: me.nickname ?? '',
    birth_date: me.birth_date ?? '',
    position: me.position as PlayerPosition,
    phone: me.phone ?? '',
    email: me.email ?? '',
    home_address: me.home_address ?? '',
    home_lat: me.home_lat,
    home_lon: me.home_lon,
  })
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const emailLocked = !me.is_admin || me.is_protected_default

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const { email, ...rest } = form
    const emailChanged = !emailLocked && email.trim().toLowerCase() !== (me.email ?? '')
    if (emailChanged && !(await confirm({
      title: 'Changer d’email ?',
      message: 'Ton compte actuel sera détaché de cette fiche : il faudra te reconnecter avec la nouvelle adresse.',
      confirmLabel: 'Changer d’email',
      tone: 'primary',
    }))) return
    void update({
      ...rest,
      last_name: form.last_name.trim() || null,
      nickname: form.nickname.trim() || null,
      birth_date: form.birth_date || null,
      phone: form.phone.trim() || null,
      home_address: form.home_address.trim() || null,
      ...(emailLocked ? {} : { email: email.trim() || null }),
    })
  }

  return (
    <>
      <ProfilePhoto />
      <Card title="Indisponibilité durable">
        <p className="text-xs text-slate-400">Modifiable à tout moment. Tu es retiré automatiquement des matchs concernés.</p>
        <Toggle label="Blessé" checked={me.is_injured} disabled={busy}
          onChange={(v) => void update({ is_injured: v })} />
        <p className="text-xs text-slate-400">Toi seul peux l’activer. Le groupe voit seulement « blessé », jamais la nature de la blessure.</p>
        {me.is_injured && (
          <Field label="Retour estimé (facultatif)">
            <Input type="date" defaultValue={me.injured_until ?? ''}
              onChange={(e) => void update({ injured_until: e.target.value || null })} />
          </Field>
        )}
        <Toggle label="Absent longue durée" checked={me.is_long_absent} disabled={busy}
          onChange={(v) => void update({ is_long_absent: v })} />
        {me.is_long_absent && (
          <Field label="Jusqu’au (facultatif)">
            <Input type="date" defaultValue={me.long_absent_until ?? ''}
              onChange={(e) => void update({ long_absent_until: e.target.value || null })} />
          </Field>
        )}
      </Card>

      <Card title="Mes informations">
        <form onSubmit={save} className="space-y-3">
          <Field label="Prénom">
            <Input required maxLength={60} value={form.first_name} onChange={(e) => set({ first_name: e.target.value })} />
          </Field>
          <Field label="Nom de famille">
            <Input required maxLength={60} autoComplete="family-name" value={form.last_name} onChange={(e) => set({ last_name: e.target.value })} />
          </Field>
          <Field label="Surnom">
            <Input maxLength={40} value={form.nickname} onChange={(e) => set({ nickname: e.target.value })} />
          </Field>
          <Field label="Date de naissance"
            hint={form.birth_date ? `${ageOn(form.birth_date, localParts(week.now, timezone).day)} ans` : undefined}>
            <Input type="date" value={form.birth_date} onChange={(e) => set({ birth_date: e.target.value })} />
          </Field>
          <Field label="Poste">
            <PositionSelect value={form.position} onChange={(e) => set({ position: e.target.value as PlayerPosition })} />
          </Field>
          <Field label="Téléphone">
            <Input type="tel" autoComplete="tel" maxLength={20} value={form.phone} onChange={(e) => set({ phone: e.target.value })} />
          </Field>
          <Field label="Email" hint={emailLocked ? 'Verrouillé' : undefined}>
            <Input type="email" disabled={emailLocked} value={form.email} onChange={(e) => set({ email: e.target.value })} />
          </Field>
          <Field label="Adresse du domicile">
            <AddressAutocomplete value={form.home_address} suggest={me.allow_external_geocoding}
              onChange={(home_address) => set({ home_address, home_lat: null, home_lon: null })}
              onSelect={(a) => set({ home_address: a.label, home_lat: a.lat, home_lon: a.lon })} />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">Enregistrer</Button>
        </form>
      </Card>
      {confirmDialog}
    </>
  )
}
