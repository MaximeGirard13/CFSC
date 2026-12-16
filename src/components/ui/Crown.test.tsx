// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Avatar } from './basics'

afterEach(cleanup)

describe('couronne du président', () => {
  it('pose une couronne sur la pastille du président', () => {
    render(<Avatar initials="MH" president />)
    expect(screen.getByRole('img', { name: 'Président' })).toBeTruthy()
  })

  it('aucune couronne pour les autres joueurs', () => {
    render(<Avatar initials="AL" />)
    expect(screen.queryByRole('img', { name: 'Président' })).toBeNull()
  })

  it('la couronne reste sur la photo comme sur les initiales', () => {
    const { rerender } = render(<Avatar src="/a.jpg" initials="MH" president size="xs" />)
    expect(screen.getByRole('img', { name: 'Président' })).toBeTruthy()
    rerender(<Avatar initials="MH" president size="xs" />)
    expect(screen.getByRole('img', { name: 'Président' })).toBeTruthy()
  })
})

describe('pastille sans photo', () => {
  it('photo si renseignée, sinon initiales, sinon neutre', () => {
    const { container, rerender } = render(<Avatar src="/a.jpg" initials="MG" seed="p1" />)
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/a.jpg')
    expect(container.textContent).toBe('')
    rerender(<Avatar initials="MG" seed="p1" />)
    expect(container.querySelector('[data-avatar="initiales"]')?.textContent).toBe('MG')
    rerender(<Avatar initials={null} seed="p1" />)
    expect(container.querySelector('[data-avatar="neutre"]')).toBeTruthy()
  })
})
