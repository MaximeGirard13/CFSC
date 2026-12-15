// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Avatar, Photo } from './basics'

afterEach(cleanup)

describe('couronne du président', () => {
  it('pose une couronne sur la photo du président', () => {
    render(<Avatar name="Matthieu" president />)
    expect(screen.getByRole('img', { name: 'Président' })).toBeTruthy()
  })

  it('aucune couronne pour les autres joueurs', () => {
    render(<Avatar name="Alex" />)
    expect(screen.queryByRole('img', { name: 'Président' })).toBeNull()
  })

  it('mini photo : couronne seulement si une photo est affichée', () => {
    const { rerender } = render(<Photo src="/a.jpg" president />)
    expect(screen.getByRole('img', { name: 'Président' })).toBeTruthy()
    rerender(<Photo president />)
    expect(screen.queryByRole('img', { name: 'Président' })).toBeNull()
  })
})
