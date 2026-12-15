// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react'
import { createElement, useEffect, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { drawComposition, fitText, jerseySvg, shareCompositionImage, type CompositionImageData, type DrawContext } from './compositionImage'

const data: CompositionImageData = {
  groupName: 'Classico Social Club',
  title: 'Compo de Joueur 1',
  when: 'Mercredi 16 décembre 2026 à 19:30',
  where: 'Five Club, 1 rue du Stade',
  teams: [
    { tone: 'turquoise', label: 'Turquoises', players: ['Joueur A', 'Joueur B', 'Joueur C', 'Joueur D', 'Joueur E'] },
    { tone: 'noire', label: 'Noirs', players: ['Joueur F', 'Joueur G', 'Joueur H', 'Joueur I', 'Un nom vraiment beaucoup trop long pour la colonne'] },
  ],
}

/** Faux contexte 2D : chaque caractère mesure 20 px, les textes et images dessinés sont relevés */
function fakeContext() {
  const texts: string[] = []
  const images: unknown[] = []
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (key === 'fillText') return (t: string) => texts.push(t)
      if (key === 'measureText') return (t: string) => ({ width: t.length * 20 })
      if (key === 'drawImage') return (img: unknown) => images.push(img)
      if (key in target) return target[key as string]
      return () => {}
    },
    set(target, key, value) { target[key as string] = value; return true },
  }) as unknown as DrawContext
  return { ctx, texts, images }
}

describe('Image de la compo', () => {
  it('écrit le groupe, le titre, la date, le lieu, les deux équipes et leurs joueurs', () => {
    const { ctx, texts } = fakeContext()
    drawComposition(ctx, data, { logo: null, jerseys: {} })
    expect(texts).toEqual(expect.arrayContaining([
      'CLASSICO SOCIAL CLUB', 'Compo de Joueur 1', '📅 Mercredi 16 décembre 2026 à 19:30', '📍 Five Club, 1 rue du Stade',
      'Turquoises', 'Noirs', 'Joueur A', 'Joueur E', 'Joueur F', 'Joueur I',
    ]))
    expect(texts).not.toContain('Noires')
    expect(texts).not.toContain('Compo proposée dans l’appli')
    expect(texts.filter((t) => /^[1-5]$/.test(t))).toHaveLength(10)
  })

  it('coupe les noms trop longs avec des points de suspension', () => {
    const { ctx, texts } = fakeContext()
    drawComposition(ctx, data, { logo: null, jerseys: {} })
    const long = texts.find((t) => t.startsWith('Un nom'))!
    expect(long.endsWith('…')).toBe(true)
    expect(long.length * 20).toBeLessThanOrEqual(462 - 86 - 32)
  })

  it('montre les initiales du groupe sans logo, et dessine le logo et les maillots quand ils sont fournis', () => {
    const without = fakeContext()
    drawComposition(without.ctx, data, { logo: null, jerseys: {} })
    expect(without.texts).toContain('CL')
    expect(without.images).toHaveLength(0)

    const withAssets = fakeContext()
    const [logo, turquoise, noire] = [{ id: 'logo' }, { id: 't' }, { id: 'n' }] as unknown as [CanvasImageSource, CanvasImageSource, CanvasImageSource]
    drawComposition(withAssets.ctx, data, { logo, jerseys: { turquoise, noire } })
    expect(withAssets.texts).not.toContain('CL')
    expect(withAssets.images).toEqual([logo, turquoise, noire])
  })

  it('laisse un texte court intact', () => {
    expect(fitText({ measureText: (t: string) => ({ width: t.length * 10 }) as TextMetrics }, 'Max', 100)).toBe('Max')
  })

  it('produit le maillot de l’appli en SVG autonome', async () => {
    const svg = await jerseySvg('noire')
    expect(svg.startsWith('<svg')).toBe(true)
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg).toContain('data-tone="noire"')
    expect(svg).toContain('width="250"')
  })
})

it('produit le maillot même appelé depuis un effet React (régression : l’image n’était jamais créée)', async () => {
  function Probe() {
    const [svg, setSvg] = useState('')
    useEffect(() => { void jerseySvg('turquoise').then(setSvg) }, [])
    return createElement('output', null, svg ? 'ok' : '')
  }
  const { container } = render(createElement(Probe))
  await waitFor(() => expect(container.textContent).toBe('ok'))
})

describe('Partage de l’image', () => {
  const file = new File(['png'], 'compo.png', { type: 'image/png' })
  const nav = (over: Partial<Navigator> = {}) => ({
    canShare: vi.fn(() => true), share: vi.fn(async () => {}), ...over,
  })

  it('passe par le menu de partage du téléphone avec le fichier', async () => {
    const n = nav()
    const fallback = vi.fn()
    expect(await shareCompositionImage(file, 'texte', { nav: n, fallback })).toBe('shared')
    expect(n.share).toHaveBeenCalledWith({ files: [file] })
    expect(fallback).not.toHaveBeenCalled()
  })

  it('ne fait rien de plus si on annule le partage', async () => {
    const n = nav({ share: vi.fn(async () => { throw new DOMException('annulé', 'AbortError') }) })
    const fallback = vi.fn()
    expect(await shareCompositionImage(file, 'texte', { nav: n, fallback })).toBe('cancelled')
    expect(fallback).not.toHaveBeenCalled()
  })

  it('se replie sur le message texte si le partage échoue ou n’existe pas', async () => {
    const fallback = vi.fn()
    const failing = nav({ share: vi.fn(async () => { throw new DOMException('refusé', 'NotAllowedError') }) })
    expect(await shareCompositionImage(file, 'texte', { nav: failing, fallback })).toBe('error')
    expect(await shareCompositionImage(file, 'texte', { nav: nav({ canShare: vi.fn(() => false) }), fallback })).toBe('text')
    expect(await shareCompositionImage(file, 'texte', { nav: {}, fallback })).toBe('text')
    expect(await shareCompositionImage(null, 'texte', { nav: nav(), fallback })).toBe('text')
    expect(fallback).toHaveBeenCalledTimes(4)
    expect(fallback).toHaveBeenCalledWith('texte')
  })
})
