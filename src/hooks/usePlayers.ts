import { useMemo } from 'react'
import { guestName, isGuest, type SlotKey } from '@/domain/selection'
import { supabase, unwrap } from '@/lib/supabase'
import type { DirectoryRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

export const displayName = (p: Pick<DirectoryRow, 'first_name' | 'nickname'>) =>
  p.nickname || p.first_name

export function usePlayers(groupId: string) {
  const query = useRealtimeQuery<DirectoryRow[]>(
    `players:${groupId}`,
    () => unwrap(supabase.from('players_directory').select('*').eq('group_id', groupId).order('first_name')),
    ['groups', 'players'],
  )
  const players = useMemo(() => query.data ?? [], [query.data])
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players])

  /** Nom affiché d'un sélectionné (joueur ou invité) */
  const nameOf = (key: SlotKey) => {
    if (isGuest(key)) return `${guestName(key)} (invité)`
    const player = byId.get(key)
    return player ? displayName(player) : 'Ancien joueur'
  }

  return { ...query, players, byId, nameOf }
}
