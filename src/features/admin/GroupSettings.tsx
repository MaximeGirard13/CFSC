import { useState, type FormEvent } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input, Select, Toggle } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { canEditEditorContact, isContactEmail } from '@/domain/contact'
import { matchSlots, MAX_MATCHES_PER_WEEK } from '@/domain/matchSlots'
import { MAX_DAYS_BEFORE } from '@/domain/opening'
import { refreshEditorContact, useEditorContact, useIsAppEditor } from '@/hooks/useEditorContact'
import { AddressAutocomplete } from '@/features/route-weather/AddressAutocomplete'
import { supabase, unwrap } from '@/lib/supabase'
import type { MatchSlot } from '@/types/database.types'
import { GroupLogo } from './GroupLogo'

const WEEKDAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

export function GroupSettings() {
  const { group, me, refreshSession } = useApp()
  // 054 : adresse universelle (toute l'appli, tous les groupes) ; seul l'éditeur (administrateur principal)
  // la modifie, depuis n'importe lequel de ses groupes ; les autres admins la voient en lecture seule
  const contactEditable = useIsAppEditor(canEditEditorContact(me))
  const currentContact = useEditorContact()
  // null = pas touché : on affiche l'adresse en vigueur, chargée en arrière-plan
  const [contactDraft, setContactDraft] = useState<string | null>(null)
  const contactValue = contactDraft ?? currentContact ?? ''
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
    short_name: group.short_name ?? '',
  })
  // Matchs 2 et 3 : gardés même si le maximum baisse, pour les retrouver s'il remonte
  const [extra, setExtra] = useState<MatchSlot[]>(() => matchSlots(group).slice(1))
  const slots: MatchSlot[] = [{
    weekday: form.match_weekday, kickoff: form.default_kickoff, duration_min: form.match_duration_min,
    open_days_before: form.open_days_before, open_time: form.default_open_time, mvp_vote: form.mvp_vote_enabled,
  }, ...extra]
  // Match 1 = réglages habituels du groupe ; matchs 2 et 3 = extra_matches
  const setSlotAt = (i: number, patch: Partial<MatchSlot>) => {
    if (i > 0) {
      setExtra((list) => list.map((slot, j) => (j === i - 1 ? { ...slot, ...patch } : slot)))
      return
    }
    const { weekday, kickoff, duration_min, open_days_before, open_time, mvp_vote } = patch
    setForm((f) => ({
      ...f,
      ...(weekday !== undefined && { match_weekday: weekday }),
      ...(kickoff !== undefined && { default_kickoff: kickoff }),
      ...(duration_min !== undefined && { match_duration_min: duration_min }),
      ...(open_days_before !== undefined && { open_days_before }),
      ...(open_time !== undefined && { default_open_time: open_time }),
      ...(mvp_vote !== undefined && { mvp_vote_enabled: mvp_vote }),
    }))
  }
  const { busy, run } = useAction()
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const save = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const video_share_url = form.video_share_url.trim() || null
      const { short_name, ...rest } = form
      // Contact envoyé par l'éditeur seul, et seulement s'il l'a changé
      const contact_email = contactDraft?.trim().toLowerCase() ?? ''
      const contactChanged = contactEditable && contactDraft !== null && contact_email !== (currentContact ?? '')
      // Sans la migration 041, la colonne short_name n'existe pas encore : on ne l'envoie pas
      const abbr = 'short_name' in group ? { short_name: short_name.trim() || null } : {}
      if (contactChanged && !contact_email) throw new Error('L’adresse de contact de l’éditeur est obligatoire')
      if (contactChanged && !isContactEmail(contact_email)) throw new Error('Adresse email de contact invalide')
      // Sans la migration 038, la colonne extra_matches n'existe pas encore : on ne l'envoie pas
      const slots = 'extra_matches' in group ? { extra_matches: extra } : {}
      await unwrap(supabase.from('groups').update({ ...rest, ...slots, ...abbr, video_share_url }).eq('id', group.id))
      if (contactChanged) {
        await unwrap(supabase.rpc('set_editor_contact_email', { p_email: contact_email }))
        setContactDraft(null)
      }
      await Promise.all([refreshSession(), refreshEditorContact()])
    }, 'Réglages enregistrés')
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <GroupLogo />
      <Card title="Groupe et terrain">
        <div className="space-y-3">
          <Field label="Nom du groupe">
            <Input required value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </Field>
          {'short_name' in group && (
            <Field label="Abréviation du club" hint="Sert au titre « Président … » (ex. CSC).">
              <Input maxLength={12} value={form.short_name} onChange={(e) => set({ short_name: e.target.value })} />
            </Field>
          )}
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
        <Field label="Matchs par semaine"
          hint="Chaque match réglé ci-dessous est créé automatiquement toutes les semaines.">
          <Select value={form.max_matches_per_week}
            onChange={(e) => set({ max_matches_per_week: Number(e.target.value) })}>
            {Array.from({ length: MAX_MATCHES_PER_WEEK }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n === 1 ? '1 match' : `${n} matchs`}</option>
            ))}
          </Select>
        </Field>
        {slots.slice(0, form.max_matches_per_week).map((slot, i) => (
          <SlotFields key={i} title={`Match ${i + 1}`} slot={slot} onChange={(patch) => setSlotAt(i, patch)} />
        ))}
        <p className="mt-3 text-xs text-slate-500">
          Ces valeurs s’appliquent aux matchs créés à partir de maintenant. L’ouverture automatique des dispos est
          aussi recalculée pour les matchs à venir dont les dispos ne sont pas encore ouvertes (sauf ceux réglés à part),
          et jamais avant la fin du match précédent. Le mode de chaque match (Automatique, Ouvrir maintenant, Sélection)
          se choisit dans Match &amp; dispos.
        </p>
      </Card>
      <Card title="Vidéos des matchs">
        <Field label="Lien du dossier de partage" hint="Lien https du serveur vidéo (Synology…), visible des seuls membres dans l’Historique.">
          <Input type="url" inputMode="url" placeholder="https://…" pattern="https://.*" value={form.video_share_url}
            onChange={(e) => set({ video_share_url: e.target.value })} />
        </Field>
      </Card>
      <Card title="Contact de l’éditeur">
        {contactEditable ? (
          <>
            <Field label="Email de contact"
              hint="Adresse PUBLIQUE et UNIQUE pour toute l’application : la changer la change pour tous les groupes (mentions légales, charte, pied de page, Mon compte, visiteurs non connectés). Utilise de préférence une adresse dédiée, pas ton adresse personnelle.">
              <Input type="email" inputMode="email" autoComplete="off" placeholder="contact@exemple.fr" maxLength={254}
                value={contactValue} onChange={(e) => setContactDraft(e.target.value)} />
            </Field>
            {currentContact !== undefined && !contactValue.trim() && (
              <p className="mt-2 text-xs text-amber-300">
                Aucune adresse renseignée : personne ne peut contacter l’éditeur. La loi (LCEN, RGPD) impose un moyen de contact direct.
              </p>
            )}
          </>
        ) : (
          <Field label="Email de contact"
            hint="Adresse publique, la même pour tous les groupes (mentions légales, charte, pied de page, Mon compte). Seul l’éditeur peut modifier cette adresse.">
            <Input type="text" readOnly disabled aria-label="Email de contact (lecture seule)"
              value={currentContact === undefined ? 'Chargement…' : currentContact || 'Pas encore renseignée'} />
          </Field>
        )}
      </Card>
      <Button type="submit" disabled={busy} className="w-full">Enregistrer les réglages</Button>
    </form>
  )
}

/** Valeurs par défaut d'un match de la semaine : jour, heure, durée, ouverture des dispos et homme du match */
function SlotFields({ title, slot, onChange }: {
  title: string; slot: MatchSlot; onChange: (patch: Partial<MatchSlot>) => void
}) {
  return (
    <fieldset className="mt-4 rounded-xl border border-slate-800 p-3">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Jour">
          <Select value={slot.weekday} onChange={(e) => onChange({ weekday: Number(e.target.value) })}>
            {WEEKDAYS.map((label, d) => <option key={label} value={d + 1}>{label}</option>)}
          </Select>
        </Field>
        <Field label="Coup d’envoi">
          <Input type="time" required value={slot.kickoff} onChange={(e) => onChange({ kickoff: e.target.value })} />
        </Field>
        <Field label="Durée (min)">
          <Input type="number" inputMode="numeric" required min={30} max={240} value={slot.duration_min}
            onChange={(e) => onChange({ duration_min: Number(e.target.value) })} />
        </Field>
      </div>
      <p className="mt-3 text-xs font-semibold text-slate-300">Ouverture automatique des dispos</p>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <Field label="Jours avant le match">
          <Input type="number" inputMode="numeric" required min={0} max={MAX_DAYS_BEFORE} value={slot.open_days_before}
            onChange={(e) => onChange({ open_days_before: Number(e.target.value) })} />
        </Field>
        <Field label="À">
          <Input type="time" required value={slot.open_time} onChange={(e) => onChange({ open_time: e.target.value })} />
        </Field>
      </div>
      <Toggle label="Vote « Homme du match »" description="Ouvert aux 10 joueurs après le match, jusqu’à minuit le soir même."
        checked={Boolean(slot.mvp_vote)} onChange={(mvp_vote) => onChange({ mvp_vote })} />
    </fieldset>
  )
}
