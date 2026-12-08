import { Card } from '@/components/ui/basics'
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

export function AvailabilitySettings({ match }: { match: MatchRow }) {
  const { roster, week, timezone } = useApp()
  const { busy, run } = useAction()
  const early = new Set(week.earlyIds(match.id))
  const opens = localParts(match.availability_opens_at ?? match.scheduled_at, timezone)
  const kickoff = localParts(match.scheduled_at, timezone)

  const apply = (action: () => Promise<unknown>) =>
    void run(async () => {
      await action()
      await week.refresh()
    }, 'Enregistré')

  const update = (patch: Partial<MatchRow>) =>
    apply(() => unwrap(supabase.from('matches').update(patch).eq('id', match.id)))

  const toggle = (playerId: string, checked: boolean) =>
    apply(() => unwrap(
      checked
        ? supabase.from('match_early_access').insert({ match_id: match.id, player_id: playerId })
        : supabase.from('match_early_access').delete().match({ match_id: match.id, player_id: playerId }),
    ))

  const setOpening = (value: string) => {
    const [day, time] = value.split('T')
    if (day && time) update({ availability_opens_at: toInstant(day, time, timezone) })
  }

  return (
    <Card title="Ouverture des disponibilités">
      <Tabs<AvailabilityMode> tabs={modes} value={match.availability_mode}
        onChange={(availability_mode) => update({ availability_mode })} />
      {match.availability_mode === 'default' && (
        <div className="mt-3">
          <Field label="Date d’ouverture" hint="Jamais après le coup d’envoi.">
            <Input type="datetime-local" key={match.availability_opens_at} disabled={busy}
              defaultValue={`${opens.day}T${opens.time}`} max={`${kickoff.day}T${kickoff.time}`}
              onBlur={(e) => e.target.value !== `${opens.day}T${opens.time}` && setOpening(e.target.value)} />
          </Field>
        </div>
      )}
      {match.availability_mode === 'players' && (
        <ul className="mt-3 grid grid-cols-2 gap-1">
          {roster.players.map((p) => (
            <li key={p.id}>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="size-5 accent-emerald-500" disabled={busy}
                  checked={early.has(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} />
                {displayName(p)}
              </label>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
