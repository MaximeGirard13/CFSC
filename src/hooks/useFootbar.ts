import { useCallback, useEffect, useState } from 'react'
import { supabase, unwrap } from '@/lib/supabase'
import { syncFootbarSession, type FootbarSession } from '@/services/footbar'

/** Connexion Footbar du joueur et séance importée pour un match */
export function useFootbar(matchId: string | undefined) {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [session, setSession] = useState<FootbarSession | null>(null)
  const [searched, setSearched] = useState(false)
  // Pourquoi aucune séance : combien Footbar en a vu autour du match, ou recherche trop récente
  const [outcome, setOutcome] = useState<{ seen?: number; throttled?: boolean }>({})

  const load = useCallback(async () => {
    const connection = await unwrap(
      supabase.from('footbar_connections').select('user_id, connected_at, last_sync_at').maybeSingle(),
    )
    setConnected(Boolean(connection))
    if (!connection || !matchId) return setSession(null)
    const stored = await unwrap(
      supabase.from('footbar_sessions').select('data').eq('match_id', matchId).maybeSingle(),
    )
    setSession(stored?.data ?? null)
  }, [matchId])

  useEffect(() => {
    setSearched(false)
    void load()
  }, [load])

  /** Demande à Footbar la séance de ce match (la fonction limite elle-même les appels) */
  const sync = async () => {
    if (!matchId) return
    const result = await syncFootbarSession(matchId)
    setSession(result.session)
    setOutcome({ seen: result.seen, throttled: result.throttled })
    setSearched(true)
    await load()
  }

  return { connected, session, searched, outcome, sync, reload: load }
}
