import { supabase } from './supabase'

/** Supprime un fichier photo ; une erreur n'empêche pas la suite (le fichier sera orphelin) */
export async function removeAvatarFile(path: string | null | undefined) {
  if (!path) return
  await supabase.storage.from('avatars').remove([path]).catch(() => undefined)
}

/**
 * Photos d'un groupe qui ne sont plus rattachées à aucune fiche : joueur anonymisé par la tâche
 * de nuit (la base ne peut pas effacer le fichier elle-même) ou suppression qui a échoué.
 */
export function orphanAvatars(groupId: string, fileNames: string[], referenced: (string | null)[]) {
  const used = new Set(referenced.filter(Boolean))
  return fileNames
    .filter((name) => name.endsWith('.jpg'))
    .map((name) => `${groupId}/${name}`)
    .filter((path) => !used.has(path))
}

/** Supprime les photos orphelines du groupe (réservé aux admins) ; renvoie leur nombre */
export async function removeOrphanAvatars(groupId: string, referenced: (string | null)[]) {
  const bucket = supabase.storage.from('avatars')
  const { data, error } = await bucket.list(groupId, { limit: 1000 })
  if (error || !data) return 0
  const orphans = orphanAvatars(groupId, data.map((file) => file.name), referenced)
  if (!orphans.length) return 0
  const removed = await bucket.remove(orphans)
  return removed.error ? 0 : orphans.length
}
