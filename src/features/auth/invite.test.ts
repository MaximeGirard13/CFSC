import { describe, expect, it } from 'vitest'
import { parseInviteCode } from './invite'

describe('parseInviteCode', () => {
  it('garde un code seul', () => {
    expect(parseInviteCode('  afc4b7a1b2c3 ')).toBe('afc4b7a1b2c3')
  })
  it('extrait le code d’un lien complet', () => {
    expect(parseInviteCode('https://cfsc.foot-club.workers.dev/join/afc4b7a1b2c3')).toBe('afc4b7a1b2c3')
  })
  it('ignore la fin du lien (/, ?, #) et les espaces', () => {
    expect(parseInviteCode(' https://x.dev/join/abc123def456/ ')).toBe('abc123def456')
    expect(parseInviteCode('https://x.dev/join/abc123def456?utm=wa#top')).toBe('abc123def456')
  })
  it('accepte un lien sans https', () => {
    expect(parseInviteCode('cfsc.foot-club.workers.dev/join/abc123def456')).toBe('abc123def456')
  })
})
