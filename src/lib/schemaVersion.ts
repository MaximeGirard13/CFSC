// Registre des migrations (064) : l'appli connaît la dernière migration dont elle a besoin.
// Si la base est en retard (migration pas encore lancée dans Supabase), les admins sont prévenus.

/** Numéro de la dernière migration du dépôt (vérifié par un test à chaque ajout dans supabase/migrations) */
export const EXPECTED_SCHEMA_VERSION = 65

/** Migrations attendues par l'appli mais pas encore lancées en base (vide si tout est à jour) */
export function missingMigrations(dbVersion: number | null, expected = EXPECTED_SCHEMA_VERSION): number[] {
  // Base d'avant la 064 : le registre n'existe pas encore
  const from = (dbVersion ?? 63) + 1
  return from > expected ? [] : Array.from({ length: expected - from + 1 }, (_, i) => from + i)
}

/** « 064 », « 065 »… comme les noms de fichiers */
export const migrationLabel = (n: number) => String(n).padStart(3, '0')
