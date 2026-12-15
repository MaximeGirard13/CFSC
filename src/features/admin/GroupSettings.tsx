import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input, Select, Toggle } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { isContactEmail } from '@/domain/contact'
import { matchSlots, MAX_MATCHES_PER_WEEK } from '@/domain/matchSlots'
import { MAX_DAYS_BEFORE } from '@/domain/opening'
import { refreshEditorContact } from '@/hooks/useEditorContact'
import { AddressAutocomplete } from '@/features/route-weather/AddressAutocomplete'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchSlot } from '@/types/database.types'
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
    max_matches_per_week: Math.min(group.max_matches_per_week, MAX_MATCHES_PER_WEEK),
    open_days_before: group.open_days_before,
    default_open_time: group.default_open_time.slice(0, 5),
    mvp_vote_enabled: group.mvp_vote_enabled,
    video_share_url: group.video_share_url ?? '',
    contact_email: group.contact_email ?? '',
  })
  // Matchs 2 et 3 : gardés même si le maximum baisse, pour les retrouver s'il remonte
  const [extra, setExtra] = useState<MatchSlot[]>(() => matchSlots(group).slice(1))
  const setSlot = (i: number, patch: Partial<MatchSlot>) =>
    setExtra((list) => list.map((slot, j) => (j === i ? { ...slot, ...patch } : slot)))
  const { busy, run } = useAction()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const video_share_url = form.video_share_url.trim() || null
      const contact_email = form.contact_email.trim() || null
      if (contact_email && !isContactEmail(contact_email)) throw new Error('Adresse email de contact invalide')
      // Sans la migration 038, la colonne extra_matches n'existe pas encore : on ne l'envoie pas
      const slots = 'extra_matches' in group ? { extra_matches: extra } : {}
      await unwrap(supabase.from('groups').update({ ...form, ...slots, video_share_url, contact_email }).eq('id', group.id))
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
        <Field label="Matchs max / semaine" hint={`De 1 à ${MAX_MATCHES_PER_WEEK}. Seul le match 1 est créé automatiquement chaque semaine ; les autres s’ajoutent dans Match & dispos.`}>
          {numberInput('max_matches_per_week', 1, MAX_MATCHES_PER_WEEK)}
        </Field>
        {form.max_matches_per_week > 1 && <h3 className="mt-4 text-sm font-semibold">Match 1</h3>}
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="Jour">{weekdaySelect('match_weekday')}</Field>
          <Field label="Coup d’envoi">
            <Input type="time" required value={form.default_kickoff}
              onChange={(e) => set({ default_kickoff: e.target.value })} />
          </Field>
          <Field label="Durée (min)">{numberInput('match_duration_min', 30, 240)}</Field>
        </div>
        {extra.slice(0, Math.max(0, form.max_matches_per_week - 1)).map((slot, i) => (
          <div key={i}>
            <h3 className="mt-4 text-sm font-semibold">Match {i + 2}</h3>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <Field label="Jour">
                <Select value={slot.weekday} onChange={(e) => setSlot(i, { weekday: Number(e.target.value) })}>
                  {WEEKDAYS.map((label, d) => <option key={label} value={d + 1}>{label}</option>)}
                </Select>
              </Field>
              <Field label="Coup d’envoi">
                <Input type="time" required value={slot.kickoff} onChange={(e) => setSlot(i, { kickoff: e.target.value })} />
              </Field>
              <Field label="Durée (min)">
                <Input type="number" inputMode="numeric" required min={30} max={240} value={slot.duration_min}
                  onChange={(e) => setSlot(i, { duration_min: Number(e.target.value) })} />
              </Field>
            </div>
          </div>
        ))}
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
          et jamais avant la fin du match précédent. La même règle d’ouverture vaut pour chaque match de la semaine. Le mode de chaque match
          (Automatique, Ouvrir maintenant, Sélection) se choisit dans Match &amp; dispos.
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
