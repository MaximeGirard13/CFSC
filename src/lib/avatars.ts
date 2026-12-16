import { supabase } from './supabase'
import { avatarStamp } from '@/domain/profile'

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

type Fiche = { id: string; group_id: string; avatar_path: string | null }

/** Mes fiches actives (une par groupe) */
async function myFiches(userId: string) {
  const { data } = await supabase.from('players').select('id, group_id, avatar_path')
    .eq('user_id', userId).is('deleted_at', null).is('anonymized_at', null)
  return (data ?? []) as Fiche[]
}

/** Copie la photo `source` dans le dossier du groupe de la fiche, puis la rattache (l'ancienne est effacée) */
async function copyTo(fiche: Fiche, source: string) {
  const target = `${fiche.group_id}/${fiche.id}-${avatarStamp(source)}.jpg`
  if (fiche.avatar_path === target) return
  if (target !== source) {
    const copied = await supabase.storage.from('avatars').copy(source, target)
    if (copied.error) return
  }
  const { error } = await supabase.from('players').update({ avatar_path: target }).eq('id', fiche.id)
  if (!error) await removeAvatarFile(fiche.avatar_path)
}

/**
 * La photo fait partie du profil commun : on la recopie (ou on l'efface) sur toutes mes fiches.
 * Le fichier reste stocké dans le dossier de chaque groupe, lisible par ses seuls membres, ce qui
 * garde intactes les règles de suppression d'un groupe ou d'une fiche.
 */
export async function setPhotoEverywhere(userId: string, path: string | null) {
  const fiches = await myFiches(userId)
  await Promise.all(fiches.map(async (fiche) => {
    if (path) return copyTo(fiche, path)
    if (!fiche.avatar_path) return
    const { error } = await supabase.from('players').update({ avatar_path: null }).eq('id', fiche.id)
    if (!error) await removeAvatarFile(fiche.avatar_path)
  }))
}

/** Rattrapage : la photo la plus récente de mes fiches est recopiée là où elle manque ou est plus ancienne */
export async function alignPhotos(userId: string) {
  const fiches = await myFiches(userId)
  const newest = fiches.map((f) => f.avatar_path).filter((p): p is string => Boolean(p))
    .sort((a, b) => avatarStamp(b) - avatarStamp(a))[0]
  if (!newest) return false
  const stale = fiches.filter((f) => avatarStamp(f.avatar_path) < avatarStamp(newest))
  await Promise.all(stale.map((fiche) => copyTo(fiche, newest)))
  return stale.length > 0
}
