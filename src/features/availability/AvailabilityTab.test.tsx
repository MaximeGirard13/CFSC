// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import { AvailabilityTab } from './AvailabilityTab'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('@/hooks/useAvailabilities', () => ({
  useAvailabilities: () => ({
    loading: false, byPlayer: new Map([['z', 'available'], ['e', 'unavailable']]), recordedAbsence: () => undefined, setStatus: async () => {},
  }),
}))

const user = userEvent.setup()
const players = [
  player('z', { first_name: 'Zoé' }),
  player('me', { first_name: 'Maxime' }),
  player('e', { first_name: 'Éloïse', nickname: 'La Fusée' }),
  player('b', { first_name: 'bruno', last_name: 'Durand' }),
  player('a', { first_name: 'Émile' }),
]

function show() {
  setApp({
    me: me({ first_name: 'Maxime' }), roster: roster(players),
    week: { match: match({ availability_mode: 'all' }), now: new Date('2026-12-14T10:00:00Z'), earlyIds: () => [] } as never,
  })
  render(<AvailabilityTab />)
}
const names = () => within(screen.getByRole('list')).queryAllByRole('listitem')
  .map((li) => li.querySelector('span.text-sm > span:last-child')?.textContent)
const search = () => screen.getByRole('searchbox', { name: 'Rechercher un joueur' })
const counter = (label: string) => screen.getByText(label).nextSibling?.textContent

afterEach(cleanup)

describe('onglet Dispos', () => {
  it('ma ligne en premier, puis ordre alphabétique sans accents ni casse (surnom si présent)', () => {
    show()
    expect(names()).toEqual(['Maxime (moi)', 'bruno', 'Émile', 'La Fusée', 'Zoé'])
  })

  it('filtre par prénom, nom ou surnom sans toucher aux compteurs', async () => {
    show()
    await user.type(search(), 'durand')
    expect(names()).toEqual(['bruno'])
    expect(screen.getByText('1 joueur sur 5')).toBeTruthy()
    await user.clear(search())
    await user.type(search(), 'eloise')
    expect(names()).toEqual(['La Fusée'])
    expect(counter('Disponibles')).toBe('1')
    expect(counter('Indisponibles')).toBe('1')
  })

  it('message si personne ne correspond, et la croix efface', async () => {
    show()
    await user.type(search(), 'zz')
    expect(names()).toHaveLength(0)
    expect(screen.getByText('Aucun joueur trouvé')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
    expect(names()).toHaveLength(5)
  })
})
