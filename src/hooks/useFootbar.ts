import { useCallback, useEffect, useState } from 'react'
import { supabase, unwrap } from '@/lib/supabase'
import { syncFootbarSession, type FootbarSession } from '@/services/footbar'

/** Connexion Footbar du joueur et séance importée pour un match */
export function useFootbar(matchId: string | undefined) {
  const [connected, setConnected] = useState<boolean | null>(null)
  const [session, setSession] = useState<FootbarSession | null>(null)
  // Toutes les séances importées du joueur, de la plus ancienne à la plus récente
  const [history, setHistory] = useState<FootbarSession[]>([])
  const [searched, setSearched] = useState(false)
  // Pourquoi aucune séance : combien Footbar en a vu autour du match, ou recherche trop récente
  const [outcome, setOutcome] = useState<{ seen?: number; throttled?: boolean }>({})

  const load = useCallback(async () => {
    const connection = await unwrap(
      supabase.from('footbar_connections').select('user_id, connected_at, last_sync_at').maybeSingle(),
    )
    setConnected(Boolean(connection))
    if (!connection) {
      setHistory([])
      return setSession(null)
    }
    const rows = await unwrap(
      supabase.from('footbar_sessions').select('data, match_id').order('start_date', { ascending: true }),
    )
    setHistory(rows.map((row) => row.data))
    setSession((matchId && rows.find((row) => row.match_id === matchId)?.data) || null)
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

  return { connected, session, history, searched, outcome, sync, reload: load }
}
