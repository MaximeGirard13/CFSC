import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { hasGroupLink } from './useGroupLink'
import type { MatchRow } from '@/types/database.types'

type Week = {
  loading?: boolean
  matches: MatchRow[]
  goToWeek: (key: string) => void
  selectMatch: (id: string | null) => void
}

const ID = /^[0-9a-f-]{36}$/i

/**
 * Lien vers un match précis (?match=… ou ?notif=…, ex. notification touchée) :
 * affiche la semaine et le match concernés, puis retire le paramètre de l'adresse.
 */
export function useMatchLink(week: Week) {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(search)
    const matchParam = params.get('match')
    const notifParam = params.get('notif')
    if (!matchParam && !notifParam) return
    // Le groupe de la notification s'ouvre d'abord (useGroupLink), le match ensuite
    if (hasGroupLink(search)) return
    if (week.loading) return
    let cancelled = false

    const show = (matchId: string | null | undefined) => {
      if (cancelled) return
      const target = matchId ? week.matches.find((m) => m.id === matchId) : undefined
      if (target) {
        week.goToWeek(target.week_key)
        week.selectMatch(target.id)
      }
      void navigate(pathname, { replace: true })
    }

    if (matchParam && ID.test(matchParam)) {
      show(matchParam)
    } else if (notifParam && ID.test(notifParam)) {
      // Ancienne fonction d'envoi : seule la notification est connue, on retrouve son match
      void supabase.from('notifications_feed').select('match_id').eq('id', notifParam).maybeSingle()
        .then(({ data }) => show(data?.match_id))
    } else {
      show(null)
    }
    return () => {
      cancelled = true
    }
  }, [search, pathname, week, navigate])
}
