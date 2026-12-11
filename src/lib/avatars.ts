import { supabase } from './supabase'

/** Supprime un fichier photo ; une erreur n'empêche pas la suite (le fichier sera orphelin) */
export async function removeAvatarFile(path: string | null | undefined) {
  if (!path) return
  await supabase.storage.from('avatars').remove([path]).catch(() => undefined)
}
