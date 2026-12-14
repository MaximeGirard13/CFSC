import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { Tabs } from '@/components/ui/Tabs'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { effectiveOpening, MAX_DAYS_BEFORE } from '@/domain/opening'
import { formatShortDate, formatTime, localParts, toInstant } from '@/domain/weeks'
import { displayName } from '@/hooks/usePlayers'
import { supabase, unwrap } from '@/lib/supabase'
import type { AvailabilityMode, MatchRow } from '@/types/database.types'

const modes = [
  { id: 'default', label: 'Automatique' },
  { id: 'all', label: 'Ouvrir maintenant' },
  { id: 'players', label: 'Sélection' },
] as const

/** Qui reçoit la notification « dispos ouvertes » */
const notified: Record<AvailabilityMode, string> = {
  default: 'Tout le groupe est prévenu à l’heure d’ouverture (sauf ceux déjà prévenus par la Sélection).',
  all: 'Tout le groupe est prévenu dès l’enregistrement (sauf ceux déjà prévenus par la Sélection).',
  players: 'Seuls les joueurs cochés sont prévenus, dès l’enregistrement.',
}

/** custom : ce match est réglé à part (date propre), sinon il suit la règle commune */
type Draft = { mode: AvailabilityMode; days: number; time: string; custom: boolean; opening: string; early: string[] }

const sameRule = (a: Draft, b: Draft) => a.days === b.days && a.time === b.time
const sameException = (a: Draft, b: Draft) => a.custom === b.custom && (!a.custom || a.opening === b.opening)
const sameDraft = (a: Draft, b: Draft) =>
  a.mode === b.mode && sameRule(a, b) && sameException(a, b) && a.early.join() === b.early.join()

/**
 * Réglages d'ouverture des dispos d'un match. En Automatique, la règle « X jours avant, à telle heure »
 * est commune à tous les matchs du groupe. Tout reste un brouillon local jusqu'au clic sur « Enregistrer ».
 */
export function AvailabilitySettings({ match }: { match: MatchRow }) {
  const { roster, week, group, timezone, refreshSession } = useApp()
  const { busy, run } = useAction()
  const matches = week.matches ?? [match]

  const opens = localParts(match.availability_opens_at ?? match.scheduled_at, timezone)
  const kickoff = localParts(match.scheduled_at, timezone)
  const saved: Draft = {
    mode: match.availability_mode,
    days: group.open_days_before,
    time: group.default_open_time.slice(0, 5),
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
  const ruleChanged = !sameRule(draft, saved)
  const ruleValid = Number.isInteger(draft.days) && draft.days >= 0 && draft.days <= MAX_DAYS_BEFORE && /^\d\d:\d\d$/.test(draft.time)
  const opening = ruleValid ? effectiveOpening(matches, match, timezone, { daysBefore: draft.days, time: draft.time }) : null
  const at = (ms: number) => {
    const iso = new Date(ms).toISOString()
    return `${formatShortDate(iso, timezone)} à ${formatTime(iso, timezone)}`
  }
  // Exception : date propre à ce match, jamais après le coup d'envoi ni avant la fin du match précédent
  const exceptionChanged = !sameException(draft, saved)
  const [openDay, openTime] = draft.opening.split('T')
  const customAt = openDay && openTime ? new Date(toInstant(openDay, openTime, timezone)).getTime() : NaN
  const customFloor = opening?.floor ?? null
  const customTooEarly = customFloor !== null && customAt < customFloor
  const customInvalid = Number.isNaN(customAt) || customAt > new Date(match.scheduled_at).getTime()
  // Automatique : jamais d'ouverture avant la fin du match précédent. Ouvrir maintenant et Sélection
  // ouvrent tout de suite, sans tenir compte de l'automatique.
  const blocked = draft.mode === 'default' && (
    (ruleChanged && (!ruleValid || Boolean(opening?.tooEarly)))
    || (draft.custom && exceptionChanged && (customInvalid || customTooEarly)))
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

      // Règle commune : la base recalcule l'ouverture de tous les matchs à venir pas encore ouverts
      if (draft.mode === 'default' && ruleChanged) {
        await unwrap(supabase.from('groups')
          .update({ open_days_before: draft.days, default_open_time: draft.time }).eq('id', group.id))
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
      await Promise.all([week.refresh(), ruleChanged ? refreshSession() : undefined])
    }, 'Enregistré')

  return (
    <Card title="Ouverture des disponibilités">
      <Tabs<AvailabilityMode> tabs={modes} value={draft.mode} onChange={(mode) => edit({ mode })} />
      <p className="mt-2 text-xs text-slate-400">{notified[draft.mode]}</p>
      {draft.mode === 'default' && (
        <div className="mt-3">
          <div className={`grid grid-cols-2 gap-3 ${draft.custom ? 'opacity-50' : ''}`} aria-disabled={draft.custom}>
            <Field label="Jours avant le match">
              <Input type="number" inputMode="numeric" min={0} max={MAX_DAYS_BEFORE} required disabled={busy || draft.custom}
                value={Number.isNaN(draft.days) ? '' : draft.days}
                onChange={(e) => edit({ days: e.target.value === '' ? NaN : Number(e.target.value) })} />
            </Field>
            <Field label="À">
              <Input type="time" required disabled={busy || draft.custom} value={draft.time}
                onChange={(e) => edit({ time: e.target.value })} />
            </Field>
          </div>
          <p className={`mt-2 text-xs text-slate-400 ${draft.custom ? 'opacity-50' : ''}`}>
            Règle commune à tous les matchs du groupe.
            {opening && !opening.tooEarly && !draft.custom && <> Pour ce match : ouverture {at(opening.at)}.</>}
          </p>
          {!ruleValid && (
            <p role="alert" className="mt-2 text-xs text-amber-300">Entre 0 et {MAX_DAYS_BEFORE} jours, avec une heure.</p>
          )}
          {opening?.tooEarly && opening.floor !== null && (
            <p role="alert" className="mt-2 text-xs text-amber-300">
              Avec cette règle, l’ouverture tomberait avant la fin du match précédent ({at(opening.floor)}).
              Choisis moins de jours ou une heure plus tardive.
            </p>
          )}
          <label className="mt-3 flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5 accent-emerald-500" disabled={busy} checked={draft.custom}
              onChange={(e) => edit({ custom: e.target.checked })} />
            Régler ce match à part
          </label>
          {draft.custom && (
            <div className="mt-2">
              <Field label="Ouverture de ce match" hint="Exception : la règle commune ne s’applique pas à ce match. Décoche pour y revenir.">
                <Input type="datetime-local" disabled={busy} value={draft.opening}
                  max={`${kickoff.day}T${kickoff.time}`} onChange={(e) => edit({ opening: e.target.value })} />
              </Field>
              {customTooEarly && customFloor !== null && (
                <p role="alert" className="mt-2 text-xs text-amber-300">
                  Cette date tombe avant la fin du match précédent ({at(customFloor)}). Choisis une date plus tardive.
                </p>
              )}
              {!customTooEarly && customInvalid && (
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
