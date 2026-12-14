import { useState } from 'react'
import { Button, Card } from '@/components/ui/basics'
import { Field, Input } from '@/components/ui/forms'
import { Tabs } from '@/components/ui/Tabs'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { localParts, toInstant } from '@/domain/weeks'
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

type Draft = { mode: AvailabilityMode; opening: string; early: string[] }

const sameDraft = (a: Draft, b: Draft) =>
  a.mode === b.mode && a.opening === b.opening && a.early.join() === b.early.join()

/**
 * Réglages d'ouverture des dispos d'un match. Mode, date et joueurs choisis
 * restent un brouillon local jusqu'au clic sur « Enregistrer ».
 */
export function AvailabilitySettings({ match }: { match: MatchRow }) {
  const { roster, week, timezone } = useApp()
  const { busy, run } = useAction()
  const opens = localParts(match.availability_opens_at ?? match.scheduled_at, timezone)
  const kickoff = localParts(match.scheduled_at, timezone)

  const saved: Draft = {
    mode: match.availability_mode,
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

  const [openDay, openTime] = draft.opening.split('T')
  const openingValid = Boolean(openDay && openTime)
  const changed = !sameDraft(draft, saved)
  const canSave = changed && (draft.mode !== 'default' || openingValid)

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
      if (draft.mode === 'default' && openDay && openTime && draft.opening !== saved.opening) {
        patch.availability_opens_at = toInstant(openDay, openTime, timezone)
      }
      if (Object.keys(patch).length) {
        await unwrap(supabase.from('matches').update(patch).eq('id', match.id))
      }
      await week.refresh()
    }, 'Enregistré')

  return (
    <Card title="Ouverture des disponibilités">
      <Tabs<AvailabilityMode> tabs={modes} value={draft.mode} onChange={(mode) => edit({ mode })} />
      <p className="mt-2 text-xs text-slate-400">{notified[draft.mode]}</p>
      {draft.mode === 'default' && (
        <div className="mt-3">
          <Field label="Date d’ouverture" hint="Jamais après le coup d’envoi.">
            <Input type="datetime-local" disabled={busy} value={draft.opening}
              max={`${kickoff.day}T${kickoff.time}`} onChange={(e) => edit({ opening: e.target.value })} />
          </Field>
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
