import { describe, expect, it } from 'vitest'
import { precacheIndexAsRoot, SW_NAVIGATE_FALLBACK } from './swNavigation'

describe('page de repli du service worker', () => {
  it('met la page en cache sous / et non index.html (redirigé par Cloudflare)', () => {
    const { manifest } = precacheIndexAsRoot([
      { url: 'index.html', revision: 'abc', size: 10 },
      { url: 'assets/app.js', revision: null, size: 20 },
    ])
    expect(manifest.map((e) => e.url)).toEqual(['/', 'assets/app.js'])
    expect(manifest[0]?.revision).toBe('abc')
    expect(SW_NAVIGATE_FALLBACK).toBe('/')
  })
})
