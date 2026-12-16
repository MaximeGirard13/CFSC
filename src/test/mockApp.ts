import { avatarIdentity } from '@/domain/initials'
// Faux contexte d'application pour les tests de composants :
// vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
import { displayName } from '@/hooks/usePlayers'
import { guestName, isGuest, type SlotKey } from '@/domain/selection'
import type { DirectoryRow, GroupRow, MatchRow, NotificationPrefs, PlayerRow } from '@/types/database.types'

export const TZ = 'Europe/Paris'

export function player(id: string, overrides: Partial<DirectoryRow> = {}): DirectoryRow {
  return {
    id, group_id: 'g1', first_name: id.toUpperCase(), last_name: null, nickname: null, avatar_path: null,
    position: 'Polyvalent', birth_date: null, is_admin: false, is_protected_default: false,
    is_long_absent: false, long_absent_since: null, long_absent_until: null,
    is_injured: false, injured_since: null, injured_until: null, email: null, has_account: true,
    ...overrides,
  }
}

const prefs: NotificationPrefs = {
  match_rescheduled: { push: true, email: false },
  selection_published: { push: true, email: false },
  composition_final: { push: true, email: false },
  availability_opened: { push: true, email: false },
  member_joined: { push: true, email: false },
}

export function me(overrides: Partial<PlayerRow> = {}): PlayerRow {
  const { has_account: _ignored, ...base } = player('me')
  return {
    ...base, user_id: 'u-me', phone: null, home_address: null, home_lat: null, home_lon: null,
    share_contact_with_group: false, allow_external_geocoding: false,
    notification_prefs: prefs, notifications_read_at: '2026-12-01T00:00:00Z',
    gdpr_consent_at: null, anonymized_at: null, deleted_at: null, deleted_reason: null,
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

export function match(overrides: Partial<MatchRow> = {}): MatchRow {
  return {
    id: 'm1', group_id: 'g1', week_key: '2026-12-16', scheduled_at: '2026-12-16T18:30:00Z', duration_min: 60,
    availability_mode: 'default', availability_opens_at: null, cancelled_at: null,
    availability_announced_at: null, availability_notified_ids: [], availability_reminded_at: null, availability_opens_custom: false, created_at: '2026-12-01T00:00:00Z',
    ...overrides,
  }
}

/** Même logique d'affichage que usePlayers, sans requête */
export function roster(players: DirectoryRow[]) {
  const byId = new Map(players.map((p) => [p.id, p]))
  const avatarOf = (_id: string): string | undefined => undefined
  return {
    players, byId, avatarOf,
    photoOf: (key: SlotKey) => (isGuest(key) ? undefined : avatarOf(key)),
    avatarInfo: (key: SlotKey) => avatarIdentity(key, byId.get(key), isGuest(key) ? undefined : avatarOf(key)),
    isPresident: (key: SlotKey) => !isGuest(key) && Boolean(byId.get(key)?.is_president),
    nameOf: (key: SlotKey) => {
      if (isGuest(key)) return `${guestName(key)} (invité)`
      const p = byId.get(key)
      return p ? displayName(p) : 'Ancien joueur'
    },
    currentName: (key: string | null, saved: string) => {
      if (!key || isGuest(key)) return saved
      const p = byId.get(key)
      return p ? displayName(p) : saved
    },
    loading: false, data: players, error: undefined, refresh: async () => {},
  }
}

const group = {
  id: 'g1', name: 'CSC', venue_name: 'Five Club', venue_address: '1 rue du Stade', timezone: TZ,
} as GroupRow

export type FakeApp = {
  me: PlayerRow
  group: GroupRow
  roster: ReturnType<typeof roster>
  week: { match: MatchRow | null; now: Date }
  timezone: string
  refreshSession: () => Promise<void>
  groups: GroupRow[]
  selectGroup: (id: string) => void
}

let current: FakeApp

/** Prépare le contexte : par défaut un membre non admin, match à venir */
export function setApp(overrides: Partial<FakeApp> = {}): FakeApp {
  current = {
    me: me(), group, roster: roster([]),
    week: { match: match(), now: new Date('2026-12-14T10:00:00Z') },
    timezone: TZ, refreshSession: async () => {},
    groups: [overrides.group ?? group], selectGroup: () => {},
    ...overrides,
  }
  return current
}

export const useApp = () => current
