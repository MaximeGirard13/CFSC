// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { me, player, roster, setApp } from '@/test/mockApp'
import { MemberList } from './MemberList'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
vi.mock('@/hooks/useHistory', () => ({ useHistory: () => ({ history: [] }) }))

const user = userEvent.setup()
const players = [
  player('a', { first_name: 'Éloïse', nickname: 'La Fusée' }),
  player('b', { first_name: 'Sébastien', last_name: 'Durand' }),
  player('c', { first_name: 'Alex' }),
]

function show() {
  setApp({ me: me(), roster: roster(players), week: { match: null, now: new Date('2026-12-14T10:00:00Z') } })
  render(<MemberList />)
}
const names = () => within(screen.getByRole('list')).queryAllByRole('listitem').map((li) => li.textContent)
const search = () => screen.getByRole('searchbox', { name: 'Rechercher un membre' })

afterEach(cleanup)

describe('recherche dans les membres', () => {
  it('filtre sans tenir compte des accents ni de la casse', async () => {
    show()
    expect(names()).toHaveLength(3)
    await user.type(search(), 'SEB')
    expect(names()).toEqual([expect.stringContaining('Sébastien Durand')])
    expect(screen.getByText('1 membre sur 3')).toBeTruthy()
  })

  it('trouve par surnom et affiche un message quand personne ne correspond', async () => {
    show()
    await user.type(search(), 'fusee')
    expect(names()).toEqual([expect.stringContaining('Éloïse')])
    await user.clear(search())
    await user.type(search(), 'zz')
    expect(names()).toHaveLength(0)
    expect(screen.getByText('Aucun membre trouvé')).toBeTruthy()
  })

  it('le bouton croix efface la recherche', async () => {
    show()
    expect(screen.queryByRole('button', { name: 'Effacer la recherche' })).toBeNull()
    await user.type(search(), 'alex')
    await user.click(screen.getByRole('button', { name: 'Effacer la recherche' }))
    expect((search() as HTMLInputElement).value).toBe('')
    expect(names()).toHaveLength(3)
  })
})

describe('gabarit des lignes membres', () => {
  it('affiche toujours nom, surnom · poste et bilan, même sans match joué', () => {
    show()
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    const eloise = items[0]!, sebastien = items[1]!
    expect(within(eloise).getByText('Éloïse')).toBeTruthy()
    expect(within(eloise).getByText(/^« La Fusée » · /)).toBeTruthy()
    expect(within(sebastien).getByText('Sébastien Durand')).toBeTruthy()
    expect(within(sebastien).getByText('Aucun match joué')).toBeTruthy()
  })
})

describe('statut affiché dans les membres', () => {
  it("n'affiche que blessure ou absence longue durée, jamais Disponible/Indisponible", () => {
    setApp({
      me: me(),
      roster: roster([player('a', { first_name: 'Ana', is_injured: true }), player('b', { first_name: 'Bob' })]),
      week: { match: null, now: new Date('2026-12-14T10:00:00Z') },
    })
    render(<MemberList />)
    const [ana, bob] = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(within(ana!).getByText('Blessé')).toBeTruthy()
    expect(bob!.textContent).not.toMatch(/Disponible|Indisponible|Sans statut/)
  })
})

describe('emails', () => {
  it('ne sont jamais affichés dans la liste, même connus', () => {
    setApp({
      me: me(),
      roster: roster([player('d', { first_name: 'Dana', email: 'dana@exemple.fr' })]),
      week: { match: null, now: new Date('2026-12-14T10:00:00Z') },
    })
    render(<MemberList />)
    expect(screen.queryByText('dana@exemple.fr')).toBeNull()
    expect(document.querySelector('a[href^="mailto:"]')).toBeNull()
  })
})
