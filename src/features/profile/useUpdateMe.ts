import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { supabase, unwrap } from '@/lib/supabase'
import type { PlayerRow } from '@/types/database.types'

/** Mise à jour de ma propre fiche */
export function useUpdateMe() {
  const { me, roster, refreshSession } = useApp()
  const { busy, run } = useAction()
  const update = (patch: Partial<PlayerRow>, success = 'Enregistré') =>
    run(async () => {
      await unwrap(supabase.from('players').update(patch).eq('id', me.id))
      await Promise.all([refreshSession(), roster.refresh()])
    }, success)
  return { busy, update }
}
