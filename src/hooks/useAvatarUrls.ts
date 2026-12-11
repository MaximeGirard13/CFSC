import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'

const REFRESH_MS = 50 * 60 * 1000

/** Adresses temporaires (1 h) des photos privées, renouvelées avant expiration */
export function useAvatarUrls(paths: (string | null)[]) {
  const unique = useMemo(() => [...new Set(paths.filter((p): p is string => Boolean(p)))].sort(), [paths])
  const key = unique.join('|')
  const [urls, setUrls] = useState<Map<string, string>>(new Map())

  useEffect(() => {
    if (!key) {
      setUrls(new Map())
      return
    }
    let cancelled = false
    const load = async () => {
      const { data } = await supabase.storage.from('avatars').createSignedUrls(key.split('|'), 3600)
      if (cancelled || !data) return
      setUrls(new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : []))))
    }
    void load()
    const timer = window.setInterval(() => void load(), REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [key])

  return urls
}
