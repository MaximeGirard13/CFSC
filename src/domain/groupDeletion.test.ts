import { describe, expect, it } from 'vitest'
import { canDeleteGroup, confirmsGroupName, daysUntil, deletionScheduled } from './groupDeletion'

describe('suppression du groupe (052)', () => {
  it('réservée au président et à l’administrateur principal', () => {
    expect(canDeleteGroup({ is_president: true })).toBe(true)
    expect(canDeleteGroup({ is_admin: true, is_protected_default: true })).toBe(true)
    expect(canDeleteGroup({ is_admin: true })).toBe(false)
    expect(canDeleteGroup({})).toBe(false)
  })

  it('confirmation : le nom exact, sans tenir compte des majuscules', () => {
    expect(confirmsGroupName('  classico social club ', 'Classico Social Club')).toBe(true)
    expect(confirmsGroupName('Classico', 'Classico Social Club')).toBe(false)
    expect(confirmsGroupName('', '')).toBe(false)
  })

  it('compte les jours restants', () => {
    const now = new Date('2026-12-16T10:00:00Z')
    expect(daysUntil('2027-01-15T10:00:00Z', now)).toBe(30)
    expect(daysUntil('2026-12-16T11:00:00Z', now)).toBe(1)
    expect(daysUntil('2026-12-15T10:00:00Z', now)).toBe(0)
    expect(deletionScheduled({ deletion_scheduled_for: null })).toBe(false)
    expect(deletionScheduled({ deletion_scheduled_for: '2027-01-15T10:00:00Z' })).toBe(true)
  })
})
