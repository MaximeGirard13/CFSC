import { useState } from 'react'
import { supabase, unwrap } from '@/lib/supabase'
import type { AccountRequestRow, GroupRow, PlayerRow } from '@/types/database.types'
import { useRealtimeQuery } from './useRealtimeQuery'

const STORAGE_KEY = 'fdm.group'

async function loadMemberships(userId: string) {
  await unwrap(supabase.rpc('claim_player_profile'))
  const players: PlayerRow[] = await unwrap(
    supabase.from('players').select('*').eq('user_id', userId).is('deleted_at', null),
  )
  const groups: GroupRow[] = players.length
    ? await unwrap(supabase.from('groups').select('*').in('id', players.map((p) => p.group_id)))
    : []
  const requests: AccountRequestRow[] = players.length
    ? []
    : await unwrap(
        supabase.from('account_requests').select('*').eq('user_id', userId)
          .order('created_at', { ascending: false }),
      )
  return { players, groups, request: requests[0] }
}

/** Fiches et groupes de l'utilisateur connecté */
export function useCurrentGroup(userId: string) {
  const [chosen, setChosen] = useState(() => localStorage.getItem(STORAGE_KEY))
  const query = useRealtimeQuery(`membership:${userId}`, () => loadMemberships(userId), [
    'players', 'groups', 'account_requests',
  ])
  const groups = query.data?.groups ?? []
  const group = groups.find((g) => g.id === chosen) ?? groups[0]
  const me = query.data?.players.find((p) => p.group_id === group?.id)

  return {
    ...query,
    group,
    me,
    groups,
    request: query.data?.request,
    selectGroup: (id: string) => {
      localStorage.setItem(STORAGE_KEY, id)
      setChosen(id)
    },
  }
}
