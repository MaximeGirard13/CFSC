// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addPlayer, emptyDraft, type Draft } from '@/domain/selection'
import { useSelectionDraft } from './useSelectionDraft'

const none = new Set<string>()
const published: Draft = { starters: ['a', 'b'], substitutes: ['c'] }

describe('useSelectionDraft', () => {
  it('part de la version de base sans être modifié', () => {
    const { result } = renderHook(() => useSelectionDraft(published, none))
    expect(result.current.draft).toEqual(published)
    expect(result.current.dirty).toBe(false)
  })

  it('devient modifié après un changement, et Annuler revient à la base', () => {
    const { result } = renderHook(() => useSelectionDraft(published, none))
    act(() => result.current.apply((d) => addPlayer(d, 'd')))
    expect(result.current.draft.starters).toEqual(['a', 'b', 'd'])
    expect(result.current.dirty).toBe(true)
    act(() => result.current.reset())
    expect(result.current.draft).toEqual(published)
    expect(result.current.dirty).toBe(false)
  })

  it('enchaîne les changements à partir du brouillon courant', () => {
    const { result } = renderHook(() => useSelectionDraft(emptyDraft, none))
    act(() => result.current.apply((d) => addPlayer(d, 'a')))
    act(() => result.current.apply((d) => addPlayer(d, 'b')))
    expect(result.current.draft.starters).toEqual(['a', 'b'])
  })

  it("n'est pas considéré modifié si on revient exactement à la base", () => {
    const { result } = renderHook(() => useSelectionDraft(published, none))
    act(() => result.current.apply((d) => ({ ...d, substitutes: [] })))
    act(() => result.current.apply((d) => ({ ...d, substitutes: ['c'] })))
    expect(result.current.dirty).toBe(false)
  })

  it('retire les absents et fait monter le premier remplaçant, sans marquer le brouillon modifié', () => {
    const { result } = renderHook(() => useSelectionDraft(published, new Set(['a'])))
    expect(result.current.draft).toEqual({ starters: ['c', 'b'], substitutes: [] })
    expect(result.current.dirty).toBe(false)
  })

  it('suit une nouvelle base (brouillon enregistré ou publication) tant que rien n’est édité', () => {
    const { result, rerender } = renderHook(({ base }) => useSelectionDraft(base, none), {
      initialProps: { base: emptyDraft },
    })
    rerender({ base: published })
    expect(result.current.draft).toEqual(published)
  })
})
