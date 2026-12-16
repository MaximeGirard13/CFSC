import { describe, expect, it } from 'vitest'
import type { PlayerRow } from '@/types/database.types'
import { avatarStamp, splitProfilePatch } from './profile'

describe('Profil commun à tous les groupes', () => {
  it('sépare le profil commun de ce qui reste propre au groupe', () => {
    const prefs = {} as PlayerRow['notification_prefs']
    const { profile, group } = splitProfilePatch({
      nickname: 'Zizou', is_injured: true, allow_external_geocoding: false,
      notification_prefs: prefs, avatar_path: null,
    })
    expect(profile).toEqual({ nickname: 'Zizou', is_injured: true, allow_external_geocoding: false })
    expect(group).toEqual({ notification_prefs: prefs, avatar_path: null })
  })

  it('lit l’horodatage d’une photo', () => {
    expect(avatarStamp('g/p-1765000000000.jpg')).toBe(1765000000000)
    expect(avatarStamp(null)).toBe(0)
    expect(avatarStamp('bizarre.png')).toBe(0)
  })
})
