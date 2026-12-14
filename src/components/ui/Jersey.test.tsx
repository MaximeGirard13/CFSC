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
    const refs = [...container.querySelectorAll('*')].flatMap((el) =>
      ['fill', 'clip-path'].map((a) => el.getAttribute(a)).filter((v) => v?.startsWith('url(#')))
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) expect(ids).toContain(ref!.slice(5, -1))
  })

  it('dessine le maillot noir avec ses manches grises, ses logos et ses poignets blancs', () => {
    const { container } = render(<><Jersey tone="turquoise" /><Jersey tone="noire" /></>)
    const [turquoise, noire] = [...container.querySelectorAll('svg')] as [SVGSVGElement, SVGSVGElement]
    const fills = (svg: Element) => [...svg.querySelectorAll('g')].map((g) => g.getAttribute('fill'))
    expect(fills(noire)).toContain('#4b5057')
    expect(fills(noire)).toContain('#f4f4f2')
    expect(fills(turquoise)).not.toContain('#4b5057')
    const cuffs = (svg: Element) => svg.querySelector('g[stroke-width="5"]')!.getAttribute('stroke')
    expect(cuffs(noire)).toBe('#f4f4f2')
    expect(cuffs(turquoise)).toBe('#33383d')
  })
})
