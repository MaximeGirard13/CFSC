import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { migrationLabel, missingMigrations } from '@/lib/schemaVersion'

/** Fonction absente : base d'avant la migration 064 (le registre n'existe pas encore) */
const NOT_FOUND = 'PGRST202'

/** Prévient les admins quand une migration attendue par l'appli n'a pas encore été lancée dans Supabase */
export function SchemaWarning() {
  const [missing, setMissing] = useState<number[]>([])
  useEffect(() => {
    let alive = true
    void Promise.resolve(supabase.rpc('schema_version')).then(({ data, error }) => {
      if (!alive) return
      // Autre erreur (réseau…) : on ne sait pas, on ne dit rien
      if (error) setMissing(error.code === NOT_FOUND ? missingMigrations(null) : [])
      else setMissing(missingMigrations(data ?? 0))
    }).catch(() => {})
    return () => { alive = false }
  }, [])
  if (missing.length === 0) return null
  const list = missing.map(migrationLabel).join(', ')
  return (
    <p role="alert" className="rounded-xl bg-amber-500/15 p-3 text-sm text-amber-200">
      <strong>Base en retard sur l’appli.</strong> {missing.length > 1 ? 'Migrations' : 'Migration'} à lancer dans
      Supabase (SQL Editor), dans l’ordre : {list}. Tant que ce n’est pas fait, certaines fonctions peuvent échouer.
    </p>
  )
}
