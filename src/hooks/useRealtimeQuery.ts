import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage, supabase } from '@/lib/supabase'

let channelId = 0

/** Charge des données puis les recharge à chaque changement Realtime des tables indiquées */
export function useRealtimeQuery<T>(key: string | null, fetcher: () => Promise<T>, tables: string[]) {
  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>({ key: null })
  const fetcherRef = useRef(fetcher)
  const keyRef = useRef(key)
  const sequence = useRef(0)
  fetcherRef.current = fetcher
  keyRef.current = key

  const refresh = useCallback(async () => {
    const current = keyRef.current
    if (current === null) return
    const run = ++sequence.current
    try {
      const data = await fetcherRef.current()
      if (run === sequence.current) setState({ key: current, data })
    } catch (error) {
      if (run === sequence.current) {
        setState((s) => ({ key: current, data: s.key === current ? s.data : undefined, error: errorMessage(error) }))
      }
    }
  }, [])

  const tableList = tables.join(',')

  useEffect(() => {
    if (key === null) return
    void refresh()
    let timer: number | undefined
    const later = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void refresh(), 150)
    }
    const channel = supabase.channel(`query-${++channelId}`)
    for (const table of tableList.split(',')) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, later)
    }
    channel.subscribe()
    window.addEventListener('focus', later)
    window.addEventListener('online', later)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', later)
      window.removeEventListener('online', later)
      void supabase.removeChannel(channel)
    }
  }, [key, tableList, refresh])

  const fresh = state.key === key
  return {
    data: fresh ? state.data : undefined,
    error: fresh ? state.error : undefined,
    loading: key !== null && (!fresh || (state.data === undefined && !state.error)),
    refresh,
  }
}
