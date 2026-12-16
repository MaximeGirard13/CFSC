import { canManagePresident } from './president'

/** Groupe dont la suppression est prévue (migration 052) : il est gelé jusqu'à la date d'effacement */
export const deletionScheduled = (group: { deletion_scheduled_for?: string | null }) =>
  Boolean(group.deletion_scheduled_for)

/** Supprimer le groupe ou annuler : mêmes personnes que pour le titre de président */
export const canDeleteGroup = canManagePresident

/** Nom tapé pour confirmer : comme la base, sans tenir compte des majuscules ni des espaces autour */
export const confirmsGroupName = (typed: string, name: string) =>
  typed.trim().toLowerCase() === name.trim().toLowerCase() && typed.trim() !== ''

/** Jours restants avant l'effacement (arrondi au jour supérieur, jamais négatif) */
export function daysUntil(iso: string, now = new Date()) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000))
}
