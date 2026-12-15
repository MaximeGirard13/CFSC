import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input, Select, Toggle } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { isContactEmail } from '@/domain/contact'
import { MAX_DAYS_BEFORE } from '@/domain/opening'
import { refreshEditorContact } from '@/hooks/useEditorContact'
import { AddressAutocomplete } from '@/features/route-weather/AddressAutocomplete'
import { supabase, unwrap } from '@/lib/supabase'
import { GroupLogo } from './GroupLogo'

const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

export function GroupSettings() {
  const { group, refreshSession } = useApp()
  const [form, setForm] = useState({
    name: group.name,
    venue_name: group.venue_name,
    venue_address: group.venue_address,
    venue_lat: group.venue_lat,
    venue_lon: group.venue_lon,
    match_weekday: group.match_weekday,
    default_kickoff: group.default_kickoff.slice(0, 5),
    match_duration_min: group.match_duration_min,
    max_matches_per_week: group.max_matches_per_week,
    open_days_before: group.open_days_before,
    default_open_time: group.default_open_time.slice(0, 5),
    mvp_vote_enabled: group.mvp_vote_enabled,
    video_share_url: group.video_share_url ?? '',
    contact_email: group.contact_email ?? '',
  })
  const { busy, run } = useAction()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const video_share_url = form.video_share_url.trim() || null
      const contact_email = form.contact_email.trim() || null
      if (contact_email && !isContactEmail(contact_email)) throw new Error('Adresse email de contact invalide')
      await unwrap(supabase.from('groups').update({ ...form, video_share_url, contact_email }).eq('id', group.id))
      await Promise.all([refreshSession(), refreshEditorContact()])
    }, 'Réglages enregistrés')
  }

  const weekdaySelect = (key: 'match_weekday') => (
    <Select value={form[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}>
      {WEEKDAYS.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
    </Select>
  )
  const numberInput = (key: 'match_duration_min' | 'max_matches_per_week' | 'open_days_before', min: number, max: number) => (
    <Input type="number" inputMode="numeric" required min={min} max={max} value={form[key]}
      onChange={(e) => set({ [key]: Number(e.target.value) })} />
  )

  return (
    <form onSubmit={save} className="space-y-4">
      <GroupLogo />
      <Card title="Groupe et terrain">
        <div className="space-y-3">
          <Field label="Nom du groupe">
            <Input required value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          <Field label="Nom du complexe">
            <Input value={form.venue_name} onChange={(e) => set({ venue_name: e.target.value })} />
          </Field>
          <Field label="Adresse du terrain" hint={`GPS : ${form.venue_lat}, ${form.venue_lon}`}>
            <AddressAutocomplete value={form.venue_address} suggest
              onChange={(venue_address) => set({ venue_address })}
              onSelect={(a) => set({ venue_address: a.label, venue_lat: a.lat, venue_lon: a.lon })} />
          </Field>
        </div>
      </Card>
      <Card title="Matchs (valeurs par défaut)">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Jour">{weekdaySelect('match_weekday')}</Field>
          <Field label="Coup d’envoi">
            <Input type="time" required value={form.default_kickoff}
              onChange={(e) => set({ default_kickoff: e.target.value })} />
          </Field>
          <Field label="Durée (min)">{numberInput('match_duration_min', 30, 240)}</Field>
          <Field label="Matchs max / semaine">{numberInput('max_matches_per_week', 1, 7)}</Field>
        </div>
        <h3 className="mt-4 text-sm font-semibold">Ouverture automatique des dispos</h3>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Field label="Jours avant le match">{numberInput('open_days_before', 0, MAX_DAYS_BEFORE)}</Field>
          <Field label="À">
            <Input type="time" required value={form.default_open_time}
              onChange={(e) => set({ default_open_time: e.target.value })} />
          </Field>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Ces valeurs s’appliquent aux matchs créés à partir de maintenant. L’ouverture automatique est aussi
          recalculée pour les matchs à venir dont les dispos ne sont pas encore ouvertes (sauf ceux réglés à part),
          et jamais avant la fin du match précédent. Le mode de chaque match (Automatique, Ouvrir maintenant,
          Sélection) se choisit dans Match &amp; dispos.
        </p>
      </Card>
      <Card title="Vidéos des matchs">
        <Field label="Lien du dossier de partage" hint="Lien https du serveur vidéo (Synology…), visible des seuls membres dans l’Historique.">
          <Input type="url" inputMode="url" placeholder="https://…" pattern="https://.*" value={form.video_share_url}
            onChange={(e) => set({ video_share_url: e.target.value })} />
        </Field>
      </Card>
      <Card title="Contact de l’éditeur">
        <Field label="Email de contact"
          hint="Adresse PUBLIQUE : affichée dans les mentions légales, la charte, le pied de page et Mon compte, même pour les visiteurs non connectés. Utilise de préférence une adresse dédiée (alias), pas ton adresse personnelle.">
          <Input type="email" inputMode="email" autoComplete="off" placeholder="contact@exemple.fr" maxLength={254}
            value={form.contact_email} onChange={(e) => set({ contact_email: e.target.value })} />
        </Field>
        {!form.contact_email.trim() && (
          <p className="mt-2 text-xs text-amber-300">
            Aucune adresse renseignée : personne ne peut contacter l’éditeur. La loi (LCEN, RGPD) impose un moyen de contact direct.
          </p>
        )}
      </Card>
      <Card title="Options">
        <Toggle label="Vote « Homme du match »" description="Ouvert aux 10 joueurs après le match, jusqu’à minuit le soir même."
          checked={form.mvp_vote_enabled} onChange={(mvp_vote_enabled) => set({ mvp_vote_enabled })} />
      </Card>
      <Button type="submit" disabled={busy} className="w-full">Enregistrer les réglages</Button>
    </form>
  )
}
