import type { PlayerRow } from '@/types/database.types'

/**
 * Champs du profil commun à tous les groupes (règle de Maxime) : une modification dans « Mon compte »
 * s'applique à toutes les fiches du compte (RPC update_my_profile, migration 058).
 * Tout le reste (rôle, préférences de notification, cloche…) reste propre à chaque groupe.
 * La photo est commune aussi, mais gérée à part (fichier copié dans le dossier de chaque groupe).
 */
export const PROFILE_FIELDS = [
  'first_name', 'last_name', 'nickname', 'birth_date', 'position', 'phone', 'home_address', 'home_lat', 'home_lon',
  'is_injured', 'injured_until', 'is_long_absent', 'long_absent_until',
  'share_contact_with_group', 'allow_external_geocoding',
] as const satisfies readonly (keyof PlayerRow)[]

type ProfileField = (typeof PROFILE_FIELDS)[number]
const isProfileField = (key: string): key is ProfileField => (PROFILE_FIELDS as readonly string[]).includes(key)

/** Sépare une modification en partie « profil commun » et partie « propre au groupe » */
export function splitProfilePatch(patch: Partial<PlayerRow>) {
  const profile: Partial<Pick<PlayerRow, ProfileField>> = {}
  const group: Partial<PlayerRow> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (isProfileField(key)) Object.assign(profile, { [key]: value })
    else Object.assign(group, { [key]: value })
  }
  return { profile, group }
}

/** Horodatage encodé dans le nom du fichier photo ({group}/{player}-{horodatage}.jpg) */
export function avatarStamp(path: string | null | undefined) {
  const match = path?.match(/-(\d+)\.jpg$/)
  return match ? Number(match[1]) : 0
}
