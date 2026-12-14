// @vitest-environment jsdom
import { DndContext, type DragEndEvent } from '@dnd-kit/core'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { player, roster, setApp } from '@/test/mockApp'
import { TeamColumn, useTeamSensors } from './TeamColumn'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

/** Deux colonnes côte à côte : A en haut à gauche, B en haut à droite */
const rects: Record<string, DOMRect> = {
  A: new DOMRect(0, 0, 100, 48),
  B: new DOMRect(200, 0, 100, 48),
}

function Board({ onDrop }: { onDrop: (from: string, to: string) => void }) {
  const sensors = useTeamSensors()
  const drop = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onDrop(String(active.id), String(over.id))
  }
  return (
    <DndContext sensors={sensors} onDragEnd={drop}>
      <TeamColumn name="Turquoises" tone="turquoise" keys={['a']} picked={null} onPick={() => {}} />
      <TeamColumn name="Noirs" tone="noire" keys={['b']} picked={null} onPick={() => {}} />
    </DndContext>
  )
}

const chip = (name: string) => screen.getByRole('button', { name: new RegExp(name) })
const touch = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] })

beforeEach(() => {
  vi.useFakeTimers()
  setApp({ roster: roster([player('a'), player('b')]) })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return rects[this.textContent?.match(/^(A|B)/)?.[1] ?? ''] ?? new DOMRect(0, 0, 0, 0)
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('glisser-déposer des équipes', () => {
  it('au doigt : un appui de 200 ms puis un glissé échange les joueurs', () => {
    const onDrop = vi.fn()
    render(<Board onDrop={onDrop} />)
    // Un téléphone envoie d’abord pointerdown, puis touchstart
    fireEvent.pointerDown(chip('A'), { pointerType: 'touch', clientX: 50, clientY: 24, isPrimary: true, button: 0 })
    fireEvent.touchStart(chip('A'), touch(50, 24))
    act(() => { vi.advanceTimersByTime(250) })
    expect(chip('A').className).toContain('opacity-80')

    act(() => { fireEvent.touchMove(chip('A'), touch(240, 24)) })
    act(() => { fireEvent.touchMove(chip('A'), touch(250, 24)) })
    act(() => { fireEvent.touchEnd(chip('A'), touch(250, 24)) })
    act(() => { vi.runAllTimers() })
    expect(onDrop).toHaveBeenCalledWith('a', 'b')
  })

  it('au doigt : un glissé rapide fait défiler la page sans attraper le joueur', () => {
    const onDrop = vi.fn()
    render(<Board onDrop={onDrop} />)
    fireEvent.pointerDown(chip('A'), { pointerType: 'touch', clientX: 50, clientY: 24, isPrimary: true, button: 0 })
    fireEvent.touchStart(chip('A'), touch(50, 24))
    fireEvent.touchMove(chip('A'), touch(50, 80))
    act(() => { vi.advanceTimersByTime(250) })
    expect(chip('A').className).not.toContain('opacity-80')
    fireEvent.touchEnd(chip('A'), touch(50, 80))
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('à la souris : le glissé marche toujours', () => {
    const onDrop = vi.fn()
    render(<Board onDrop={onDrop} />)
    fireEvent.mouseDown(chip('A'), { clientX: 50, clientY: 24, button: 0 })
    act(() => { fireEvent.mouseMove(document, { clientX: 240, clientY: 24 }) })
    expect(chip('A').className).toContain('opacity-80')
    act(() => { fireEvent.mouseMove(document, { clientX: 250, clientY: 24 }) })
    act(() => { fireEvent.mouseUp(document, { clientX: 250, clientY: 24 }) })
    act(() => { vi.runAllTimers() })
    expect(onDrop).toHaveBeenCalledWith('a', 'b')
  })
})
