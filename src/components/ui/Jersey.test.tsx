// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Jersey } from './Jersey'

afterEach(cleanup)

describe('Maillot du club', () => {
  it('a un nom accessible quand il porte une information', () => {
    render(<Jersey tone="turquoise" label={5} title="Maillot Turquoises : 5 buts" />)
    const img = screen.getByRole('img', { name: 'Maillot Turquoises : 5 buts' })
    expect(img.getAttribute('data-tone')).toBe('turquoise')
    expect(img.textContent).toBe('5')
  })

  it('est ignoré par les lecteurs d’écran quand il est décoratif', () => {
    const { container } = render(<Jersey tone="noire" />)
    expect(container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('donne des identifiants uniques à chaque maillot (motifs et découpes)', () => {
    const { container } = render(<><Jersey tone="turquoise" /><Jersey tone="noire" /></>)
    const ids = [...container.querySelectorAll('[id]')].map((el) => el.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const el of container.querySelectorAll('[fill^="url(#"], [clip-path^="url(#"]')) {
      const ref = (el.getAttribute('fill') ?? el.getAttribute('clip-path'))!.slice(5, -1)
      expect(ids).toContain(ref)
    }
  })
})
