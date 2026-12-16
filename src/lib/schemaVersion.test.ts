import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EXPECTED_SCHEMA_VERSION, migrationLabel, missingMigrations } from './schemaVersion'

describe('registre des migrations', () => {
  it('l’appli attend la dernière migration du dépôt', () => {
    const files = readdirSync(new URL('../../supabase/migrations/', import.meta.url))
    const last = Math.max(...files.map((f) => Number(f.slice(0, 3))))
    expect(EXPECTED_SCHEMA_VERSION).toBe(last)
  })

  it('liste les migrations à lancer', () => {
    expect(missingMigrations(64, 64)).toEqual([])
    expect(missingMigrations(65, 64)).toEqual([])
    expect(missingMigrations(63, 65)).toEqual([64, 65])
    // Registre absent (base d'avant la 064)
    expect(missingMigrations(null, 64)).toEqual([64])
  })

  it('écrit les numéros comme les fichiers', () => {
    expect(migrationLabel(64)).toBe('064')
  })
})
