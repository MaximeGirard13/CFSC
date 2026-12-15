import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { useAction, useToast } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { slotRule } from '@/domain/matchSlots'
import { effectiveOpening } from '@/domain/opening'
import { formatShortDate, formatTime, localParts, toInstant } from '@/domain/weeks'
import { displayName } from '@/hooks/usePlayers'
import { supabase, unwrap } from '@/lib/supabase'
import type { AvailabilityMode, MatchRow } from '@/types/database.types'

const modes = [
  { id: 'default', label: 'Automatique' },
  { id: 'all', label: 'Ouvrir maintenant' },
  { id: 'players', label: 'Sélection' },
] as const

/** Ce que fait chaque mode, et qui reçoit la notification « dispos ouvertes » */
const descriptions: Record<AvailabilityMode, string> = {
  default: 'Ouverture à la date prévue (réglage par défaut ou date propre à ce match). Tout le groupe reçoit une notification à ce moment-là. Si c’est déjà ouvert, « Enregistrer » la renvoie.',
  all: 'Ouverture tout de suite. Chaque « Enregistrer » envoie une notification à tout le groupe.',
  players: 'Ouverture tout de suite, seulement pour les joueurs cochés. Chaque « Enregistrer » envoie une notification à eux seuls.',
}

/** custom : ce match est réglé à part (date propre), sinon il suit la règle par défaut du groupe */
type Draft = { mode: AvailabilityMode; custom: boolean; opening: string; early: string[] }

const sameException = (a: Draft, b: Draft) => a.custom === b.custom && (!a.custom || a.opening === b.opening)
const sameDraft = (a: Draft, b: Draft) =>
  a.mode === b.mode && sameException(a, b) && a.early.join() === b.early.join()

/**
 * Ouverture des dispos d'un match : Automatique (règle par défaut des Réglages, ou date propre à ce match),
 * Ouvrir maintenant ou Sélection. Tout reste un brouillon local jusqu'au clic sur « Enregistrer ».
 */
export function AvailabilitySettings({ match }: { match: MatchRow }) {
  const { roster, week, group, timezone } = useApp()
  const { busy, run } = useAction()
  const toast = useToast()
  const matches = week.matches ?? [match]

  const opens = localParts(match.availability_opens_at ?? match.scheduled_at, timezone)
  const kickoff = localParts(match.scheduled_at, timezone)
  const saved: Draft = {
    mode: match.availability_mode,
    custom: Boolean(match.availability_opens_custom),
    opening: `${opens.day}T${opens.time}`,
    early: [...week.earlyIds(match.id)].sort(),
  }
  const [draft, setDraft] = useState(saved)
  // Des valeurs rechargées depuis le serveur remplacent le brouillon en cours
  const [lastSaved, setLastSaved] = useState(saved)
  if (!sameDraft(lastSaved, saved)) {
    setLastSaved(saved)
    setDraft(saved)
  }

  const changed = !sameDraft(draft, saved)
  const rule = slotRule(group, match.slot)
  // La base ne fait jamais ouvrir avant la fin du match précédent (Automatique, hors exception)
  const opening = effectiveOpening(matches, match, timezone, rule)
  const at = (ms: number) => {
    const iso = new Date(ms).toISOString()
    return `${formatShortDate(iso, timezone)} à ${formatTime(iso, timezone)}`
  }
  const ruleLabel = `${rule.daysBefore === 0 ? 'le jour du match' : `${rule.daysBefore} jour${rule.daysBefore > 1 ? 's' : ''} avant`} à ${rule.time}`
  // Exception : date propre à ce match, jamais après le coup d'envoi (la fin du match précédent ne compte pas)
  const exceptionChanged = !sameException(draft, saved)
  const [openDay, openTime] = draft.opening.split('T')
  const customAt = openDay && openTime ? new Date(toInstant(openDay, openTime, timezone)).getTime() : NaN
  const customInvalid = Number.isNaN(customAt) || customAt > new Date(match.scheduled_at).getTime()
  const blocked = draft.mode === 'default' && draft.custom && exceptionChanged && customInvalid
  const canSave = changed && !blocked

  const edit = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  const toggle = (playerId: string, checked: boolean) =>
    setDraft((d) => ({
      ...d,
      early: (checked ? [...d.early, playerId] : d.early.filter((id) => id !== playerId)).sort(),
    }))

  const save = () =>
    void run(async () => {
      // Joueurs d'abord : quand la sélection s'ouvre, la liste est déjà prête
      const added = draft.early.filter((id) => !saved.early.includes(id))
      const removed = saved.early.filter((id) => !draft.early.includes(id))
      if (added.length) {
        await unwrap(supabase.from('match_early_access')
          .insert(added.map((player_id) => ({ match_id: match.id, player_id }))))
      }
      for (const player_id of removed) {
        await unwrap(supabase.from('match_early_access').delete().match({ match_id: match.id, player_id }))
      }
      const patch: Partial<MatchRow> = {}
      if (draft.mode !== saved.mode) patch.availability_mode = draft.mode
      if (draft.mode === 'default' && exceptionChanged) {
        patch.availability_opens_custom = draft.custom
        if (draft.custom) patch.availability_opens_at = toInstant(openDay ?? '', openTime ?? '', timezone)
      }
      if (Object.keys(patch).length) {
        await unwrap(supabase.from('matches').update(patch).eq('id', match.id))
      }
      // Chaque ouverture enregistrée renvoie la notification (une toutes les 2 min au plus, vérifié en base)
      const { data, error } = await supabase.rpc('reannounce_availability', { p_match_id: match.id })
      await week.refresh()
      // Sans la migration 045, la fonction n'existe pas : l'enregistrement reste valable
      toast(error ? 'Enregistré' : data === 'sent' ? 'Enregistré · notification envoyée'
        : data === 'queued' ? 'Enregistré · notification envoyée d’ici 2 à 4 min (une toutes les 2 min au plus)'
        : data === 'scheduled' ? 'Enregistré · notification à l’heure d’ouverture'
        : data === 'cooldown' ? 'Enregistré · notification déjà envoyée il y a moins de 2 min' : 'Enregistré')
    })

  return (
    <Card title="Ouverture des disponibilités">
      <fieldset className="space-y-2">
        <legend className="sr-only">Mode d’ouverture</legend>
        {modes.map((m) => (
          <label key={m.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
            draft.mode === m.id ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-800'}`}>
            <input type="radio" name={`mode-${match.id}`} className="mt-0.5 size-5 shrink-0 accent-emerald-500"
              disabled={busy} checked={draft.mode === m.id} onChange={() => edit({ mode: m.id })} />
            <span>
              <span className="block text-sm font-semibold">{m.label}</span>
              <span className="block text-xs text-slate-400">{descriptions[m.id]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="mt-2 text-xs text-slate-500">
        Une notification toutes les 2 minutes au plus : si tu enregistres juste après un envoi, la suivante part
        toute seule 2 à 4 minutes plus tard.
      </p>
      {draft.mode === 'default' && (
        <div className="mt-3">
          <p className={`text-xs text-slate-400 ${draft.custom ? 'opacity-50' : ''}`}>
            Réglage par défaut : {ruleLabel}.
            {!draft.custom && <> Pour ce match : ouverture {at(opening.at)}{opening.tooEarly ? ' (fin du match précédent)' : ''}.</>}
          </p>
          <label className="mt-3 flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5 accent-emerald-500" disabled={busy} checked={draft.custom}
              onChange={(e) => edit({ custom: e.target.checked })} />
            Régler ce match à part
          </label>
          {draft.custom && (
            <div className="mt-2">
              <Field label="Ouverture de ce match" hint="Exception : le réglage par défaut ne s’applique pas à ce match. Décoche pour y revenir.">
                <Input type="datetime-local" disabled={busy} value={draft.opening}
                  max={`${kickoff.day}T${kickoff.time}`} onChange={(e) => edit({ opening: e.target.value })} />
              </Field>
              {customInvalid && (
                <p role="alert" className="mt-2 text-xs text-amber-300">Choisis une date avant le coup d’envoi.</p>
              )}
            </div>
          )}
        </div>
      )}
      {draft.mode === 'players' && (
        <ul className="mt-3 grid grid-cols-2 gap-1">
          {roster.players.map((p) => (
            <li key={p.id}>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="size-5 accent-emerald-500" disabled={busy}
                  checked={draft.early.includes(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} />
                {displayName(p)}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-end gap-2">
        {changed && <p role="status" className="mr-auto text-xs text-amber-400">Modifications non enregistrées</p>}
        {changed && (
          <Button small variant="ghost" disabled={busy} onClick={() => setDraft(saved)}>Annuler</Button>
        )}
        <Button small disabled={busy || !canSave} onClick={save}>Enregistrer</Button>
      </div>
    </Card>
  )
}
