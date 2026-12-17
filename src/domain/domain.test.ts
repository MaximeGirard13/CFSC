import { describe, expect, it } from 'vitest'
import { canEditAvailability, effectiveStatus, isOpenForEveryone } from './availability'
import { ageOn, nextBirthday } from './birthdays'
import { deletionBlocker } from './gdpr'
import { isStrongPassword, passwordRules } from './password'
import { initialTeams, invertColors, isValidLineup, playersChanged, swap } from './lineup'
import { addPlayer, emptyDraft, guestKey, removePlayer, withoutAbsent } from './selection'
import { jerseyRecords, matchOutcome, mvpWinners } from './stats'
import type { HistoryRow } from '@/types/database.types'
import { departureAdvice } from './traffic'
import { localParts, matchPhase, toInstant, upcomingWeekKey, weekBounds, weekKeyOf } from './weeks'

const TZ = 'Europe/Paris'
const ten = Array.from({ length: 10 }, (_, i) => `p${i}`)

describe('semaines', () => {
  it('rattache chaque jour au mercredi de sa semaine', () => {
    expect(weekKeyOf('2026-12-07')).toBe('2026-12-09')
    expect(weekKeyOf('2026-12-13')).toBe('2026-12-09')
    expect(weekBounds('2026-12-09')).toEqual({ monday: '2026-12-07', sunday: '2026-12-13' })
  })
  it('passe à la semaine suivante après le jour de match', () => {
    expect(upcomingWeekKey(new Date('2026-12-09T10:00:00Z'), TZ, 3)).toBe('2026-12-09')
    expect(upcomingWeekKey(new Date('2026-12-10T10:00:00Z'), TZ, 3)).toBe('2026-12-16')
  })
  it('gère heure d’été et d’hiver', () => {
    expect(toInstant('2026-12-09', '19:30', TZ)).toBe('2026-12-09T18:30:00.000Z')
    expect(toInstant('2026-07-08', '19:30', TZ)).toBe('2026-07-08T17:30:00.000Z')
    expect(localParts('2026-07-08T17:30:00Z', TZ)).toEqual({ day: '2026-07-08', time: '19:30' })
  })
  it('distingue à venir, en cours, terminé', () => {
    const match = { scheduled_at: '2026-12-09T18:30:00Z', duration_min: 60 }
    expect(matchPhase(match, new Date('2026-12-09T18:00:00Z'))).toBe('upcoming')
    expect(matchPhase(match, new Date('2026-12-09T19:00:00Z'))).toBe('live')
    expect(matchPhase(match, new Date('2026-12-09T19:30:00Z'))).toBe('finished')
  })
})

describe('disponibilités', () => {
  const match = {
    scheduled_at: '2026-12-09T18:30:00Z', duration_min: 60, cancelled_at: null,
    availability_mode: 'default' as const, availability_opens_at: '2026-12-07T07:00:00Z',
  }
  const me = { id: 'a', is_admin: false }
  it('respecte la date d’ouverture et le mode sélection', () => {
    expect(canEditAvailability(match, 'a', me, [], new Date('2026-12-06T12:00:00Z'))).toBe(false)
    expect(canEditAvailability(match, 'a', me, [], new Date('2026-12-07T12:00:00Z'))).toBe(true)
    expect(canEditAvailability(match, 'b', me, [], new Date('2026-12-07T12:00:00Z'))).toBe(false)
    const preview = { ...match, availability_mode: 'players' as const }
    expect(canEditAvailability(preview, 'a', me, ['a'], new Date('2026-12-01T00:00:00Z'))).toBe(true)
    expect(canEditAvailability(preview, 'a', me, [], new Date('2026-12-08T00:00:00Z'))).toBe(false)
  })
  it('verrouille même l’admin après le coup d’envoi', () => {
    expect(canEditAvailability(match, 'a', { ...me, is_admin: true }, [], new Date('2026-12-09T19:00:00Z'))).toBe(false)
  })
  it('fait primer la blessure sur la saisie, sur la période seulement', () => {
    const player = {
      is_injured: true, injured_since: '2026-12-01', injured_until: '2026-12-10',
      is_long_absent: false, long_absent_since: null, long_absent_until: null,
    }
    expect(effectiveStatus(player, 'available', '2026-12-09')).toBe('injured')
    expect(effectiveStatus(player, 'available', '2026-12-16')).toBe('available')
  })
  it("match passé : l'absence notée pour le match prime sur la fiche actuelle", () => {
    const healthy = {
      is_injured: false, injured_since: null, injured_until: null,
      is_long_absent: false, long_absent_since: null, long_absent_until: null,
    }
    expect(effectiveStatus(healthy, undefined, '2026-12-16', 'injured')).toBe('injured')
    expect(effectiveStatus({ ...healthy, is_injured: true }, 'available', '2026-12-16', null)).toBe('available')
    expect(effectiveStatus({ ...healthy, is_injured: true }, 'available', '2026-12-16', undefined)).toBe('injured')
  })
})

describe('les 10', () => {
  it('remplit titulaires puis remplaçants, jamais d’invité remplaçant', () => {
    const full = [...ten, 's1'].reduce(addPlayer, emptyDraft)
    expect(full.starters).toHaveLength(10)
    expect(full.substitutes).toEqual(['s1'])
    expect(addPlayer(full, guestKey('Zizou'))).toBe(full)
  })
  it('promeut le premier remplaçant à la même place', () => {
    const draft = [...ten, 's1', 's2'].reduce(addPlayer, emptyDraft)
    const next = removePlayer(draft, 'p3')
    expect(next.starters[3]).toBe('s1')
    expect(next.substitutes).toEqual(['s2'])
    expect(withoutAbsent(draft, new Set(['p0', 's1'])).starters[0]).toBe('s2')
  })
})

describe('compos', () => {
  it('sépare les gardiens, échange et inverse', () => {
    const teams = initialTeams(ten, (k) => (k === 'p4' || k === 'p9' ? 'Gardien' : 'Milieu'))
    expect(teams.turquoise).toContain('p4')
    expect(teams.noire).toContain('p9')
    expect(isValidLineup(teams, ten)).toBe(true)
    expect(swap(teams, 'p4', 'p9').turquoise).toContain('p9')
    expect(invertColors(teams).noire).toEqual(teams.turquoise)
    expect(playersChanged(teams, [...ten.slice(1), 'x'])).toBe(true)
  })
})

describe('divers', () => {
  it('calcule âge et prochain anniversaire', () => {
    expect(ageOn('1994-12-18', '2026-12-08')).toBe(31)
    expect(nextBirthday('1994-12-18', '2026-12-08')).toEqual({ date: '2026-12-18', daysUntil: 10, age: 32 })
    expect(nextBirthday('1996-03-14', '2026-12-08').date).toBe('2027-03-14')
  })
  it('conseille un départ qui arrive 15 min avant', () => {
    const advice = departureAdvice('2026-12-09T18:30:00Z', 20 * 60, TZ)
    expect(advice.coefficient).toBe(1.45)
    expect(advice.durationMin).toBe(29)
    expect(advice.departure).toBe('2026-12-09T17:46:00.000Z')
  })
  it('protège admin principal et dernier admin', () => {
    const boss = { id: '1', is_admin: true, is_protected_default: false }
    expect(deletionBlocker(boss, [boss])).toMatch('dernier')
    expect(deletionBlocker({ ...boss, is_protected_default: true }, [])).toMatch('principal')
    expect(deletionBlocker(boss, [boss, { ...boss, id: '2' }])).toBeNull()
    expect(deletionBlocker({ ...boss, is_president: true }, [boss, { ...boss, id: '2' }])).toMatch('transmets')
  })
  it('désigne les ex æquo à l’homme du match', () => {
    const votes = ['a', 'b', 'a', 'b', 'c'].map((voted_player_id) => ({ voted_player_id }))
    expect(mvpWinners(votes)).toEqual({ ids: ['a', 'b'], votes: 2 })
  })
})

describe('bilan des maillots', () => {
  const game = (t: number | null, n: number | null, turquoise: string[], noire: string[]) => ({
    score_turquoise: t, score_noire: n,
    turquoise: turquoise.map((key) => ({ key, name: key })), noire: noire.map((key) => ({ key, name: key })),
  }) as HistoryRow
  const history = [game(5, 3, ['me', 'a'], ['b']), game(2, 2, ['a'], ['me']), game(1, 4, ['me'], ['b']), game(null, null, ['b'], ['me'])]

  it('désigne le maillot vainqueur, le nul ou rien sans score', () => {
    expect(history.map(matchOutcome)).toEqual(['turquoise', 'nul', 'noire', null])
  })
  it('compte les victoires de chaque couleur', () => {
    const { teams } = jerseyRecords(history)
    expect(teams.turquoise).toEqual({ played: 4, wins: 1, draws: 1, losses: 1 })
    expect(teams.noire).toEqual({ played: 4, wins: 1, draws: 1, losses: 1 })
  })
  it('compte les matchs d’un joueur sous chaque maillot', () => {
    const { player } = jerseyRecords(history, 'me')
    expect(player.turquoise).toEqual({ played: 2, wins: 1, draws: 0, losses: 1 })
    expect(player.noire).toEqual({ played: 2, wins: 0, draws: 1, losses: 0 })
  })
})

describe('ouverture des dispos à tout le groupe', () => {
  const base = {
    scheduled_at: '2026-12-09T18:30:00Z', duration_min: 60, cancelled_at: null,
    availability_mode: 'default' as const, availability_opens_at: '2026-12-07T07:00:00Z',
  }
  it('suit l’heure d’ouverture en mode par défaut', () => {
    expect(isOpenForEveryone(base, new Date('2026-12-07T06:59:00Z'))).toBe(false)
    expect(isOpenForEveryone(base, new Date('2026-12-07T07:00:00Z'))).toBe(true)
  })
  it('n’est jamais ouvert à tous en avant-première, ni après le coup d’envoi', () => {
    expect(isOpenForEveryone({ ...base, availability_mode: 'players' }, new Date('2026-12-08T10:00:00Z'))).toBe(false)
    expect(isOpenForEveryone({ ...base, availability_mode: 'all' }, new Date('2026-12-09T19:00:00Z'))).toBe(false)
    expect(isOpenForEveryone({ ...base, availability_mode: 'all' }, new Date('2026-12-05T10:00:00Z'))).toBe(true)
  })
})

describe('règles de mot de passe', () => {
  it('accepte 12 caractères avec les 4 types', () => {
    expect(isStrongPassword('Foot-du-Mercredi7')).toBe(true)
    expect(isStrongPassword('Ab1!Ab1!Ab1!')).toBe(true)
  })
  it('refuse un mot de passe trop court ou incomplet', () => {
    expect(isStrongPassword('Ab1!Ab1!Ab1')).toBe(false)
    expect(isStrongPassword('motdepasselong1!')).toBe(false)
    expect(isStrongPassword('MOTDEPASSELONG1!')).toBe(false)
    expect(isStrongPassword('MotDePasseLong!!')).toBe(false)
    expect(isStrongPassword('MotDePasseLong12')).toBe(false)
  })
  it('détaille chaque règle pour l’affichage', () => {
    expect(passwordRules('abc').filter((r) => r.ok).map((r) => r.id)).toEqual(['lower'])
    expect(passwordRules('é1!').find((r) => r.id === 'lower')?.ok).toBe(true)
  })
})

describe('formatShortDateWithYear', () => {
  it('ajoute l’année seulement si elle diffère de l’année en cours', async () => {
    const { formatShortDateWithYear } = await import('./weeks')
    const now = new Date('2027-01-06T10:00:00Z')
    expect(formatShortDateWithYear('2026-12-09T18:30:00Z', 'Europe/Paris', now)).toBe('mer. 9 déc. 2026')
    expect(formatShortDateWithYear('2027-01-06T18:30:00Z', 'Europe/Paris', now)).toBe('mer. 6 janv.')
  })
})

describe('Bandeau : plage de la semaine', () => {
  it('du lundi au dimanche, en abrégé', async () => {
    const { formatWeekRange } = await import('./weeks')
    expect(formatWeekRange('2026-12-14', '2026-12-20')).toBe('14 au 20 déc. 2026')
    expect(formatWeekRange('2026-11-30', '2026-12-06')).toBe('30 nov. au 6 déc. 2026')
    expect(formatWeekRange('2026-12-28', '2027-01-03')).toBe('28 déc. 2026 au 3 janv. 2027')
  })
})
