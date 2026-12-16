import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import { splitProfilePatch } from '@/domain/profile'
import { supabase, unwrap } from '@/lib/supabase'
import type { PlayerRow } from '@/types/database.types'

/**
 * Mise à jour de ma propre fiche. Les champs du profil commun s'appliquent à toutes mes fiches
 * (tous mes groupes) ; le reste, comme les préférences de notification, ne touche que ce groupe.
 */
export function useUpdateMe() {
  const { me, roster, refreshSession } = useApp()
  const { busy, run } = useAction()
  const update = (patch: Partial<PlayerRow>, success = 'Enregistré') =>
    run(async () => {
      const { profile, group } = splitProfilePatch(patch)
      if (Object.keys(profile).length) {
        await unwrap(supabase.rpc('update_my_profile', { p_player_id: me.id, p_profile: profile }))
      }
      if (Object.keys(group).length) {
        await unwrap(supabase.from('players').update(group).eq('id', me.id))
      }
      await Promise.all([refreshSession(), roster.refresh()])
    }, success)
  return { busy, update }
}
