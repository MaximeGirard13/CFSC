import { useEffect, useMemo, useState } from 'react'
import { addWeeks, nextMatch, upcomingWeekKey, weekKeyOf, localParts } from '@/domain/weeks'
import { supabase, unwrap } from '@/lib/supabase'
import type { EarlyAccessRow, GroupRow, MatchRow } from '@/types/database.types'
import { shownInWeek } from '@/domain/matchSlots'
import { useNow } from './useNow'
import { useRealtimeQuery } from './useRealtimeQuery'

async function loadMatches(groupId: string) {
  const matches: MatchRow[] = await unwrap(
    supabase.from('matches').select('*').eq('group_id', groupId).order('scheduled_at'),
  )
  const early: EarlyAccessRow[] = await unwrap(supabase.from('match_early_access').select('*'))
  return { matches, early }
}

/** Semaine et match sélectionnés */
export function useMatchWeek(group: GroupRow) {
  const now = useNow()
  const query = useRealtimeQuery(`matches:${group.id}`, () => loadMatches(group.id), [
    'matches', 'match_early_access',
  ])
  const matches = useMemo(() => query.data?.matches ?? [], [query.data])

  // Annonce les ouvertures de dispos arrivées à l'heure prévue (sans doublon côté serveur)
  useEffect(() => {
    const announce = () => void supabase.rpc('announce_open_availability')
    announce()
    const timer = window.setInterval(announce, 120_000)
    return () => window.clearInterval(timer)
  }, [group.id])
  const [chosenWeek, setWeek] = useState<string | null>(null)
  const [chosenMatch, setMatchId] = useState<string | null>(null)

  const upcoming = nextMatch(matches, now)
  const defaultWeek = upcomingWeekKey(now, group.timezone, group.match_weekday)
  const currentWeek = weekKeyOf(localParts(now, group.timezone).day)
  const homeWeek = upcoming && upcoming.week_key <= defaultWeek ? upcoming.week_key : defaultWeek
  const weekKey = chosenWeek ?? homeWeek

  const weekMatches = matches.filter((m) => m.week_key === weekKey && !m.cancelled_at)
  const match =
    weekMatches.find((m) => m.id === chosenMatch) ?? nextMatch(weekMatches, now) ?? weekMatches.at(-1)
  // Un seul match par horaire : l'actif, sinon le dernier annulé (les doublons d'essais sont ignorés)
  const oneByTime = (list: MatchRow[]) => {
    const byTime = new Map<number, MatchRow>()
    for (const m of list) {
      const at = new Date(m.scheduled_at).getTime()
      const kept = byTime.get(at)
      const better = !kept || (kept.cancelled_at && (!m.cancelled_at || m.cancelled_at > kept.cancelled_at))
      if (better) byTime.set(at, m)
    }
    return [...byTime.values()].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
  }
  // Un match 2 ou 3 annulé disparaît (il ne se rétablit pas) ; un match 1 annulé reste affiché barré
  const inWeek = matches.filter((m) => m.week_key === weekKey && shownInWeek(m))
  // Bandeau : tous les matchs de la semaine, annulés compris (barrés)
  const weekShownMatches = oneByTime(inWeek)
  // Administration › Match & dispos : les matchs annulés à venir restent choisissables (pour les rétablir)
  const weekAllMatches = oneByTime(inWeek.filter((m) => !m.cancelled_at || new Date(m.scheduled_at) > now))
  const adminMatch = weekAllMatches.find((m) => m.id === chosenMatch) ?? match
    ?? weekAllMatches.filter((m) => m.cancelled_at).sort((a, b) => b.cancelled_at!.localeCompare(a.cancelled_at!))[0]

  // Crée le match par défaut des semaines courantes ou futures
  const missing = Boolean(query.data) && weekKey >= currentWeek && !matches.some((m) => m.week_key === weekKey)
  const { refresh } = query
  useEffect(() => {
    if (!missing) return
    void supabase.rpc('ensure_week_matches', { p_group_id: group.id, p_week_key: weekKey })
      .then(({ error }) => {
        if (!error) void refresh()
      })
  }, [missing, group.id, weekKey, refresh])

  return {
    ...query,
    now,
    matches,
    weekKey,
    weekMatches,
    match,
    weekAllMatches,
    weekShownMatches,
    adminMatch,
    nextMatch: upcoming,
    earlyIds: (matchId: string) =>
      (query.data?.early ?? []).filter((e) => e.match_id === matchId).map((e) => e.player_id),
    isHomeWeek: weekKey === homeWeek,
    goToWeek: (key: string) => {
      setWeek(key)
      setMatchId(null)
    },
    shiftWeek: (step: number) => {
      setWeek(addWeeks(weekKey, step))
      setMatchId(null)
    },
    selectMatch: setMatchId,
    goHome: () => {
      setWeek(null)
      setMatchId(null)
    },
  }
}
