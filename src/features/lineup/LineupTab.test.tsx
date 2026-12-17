// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import type { Composition } from '@/hooks/useCompositions'
import '@/test/dialog'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import LineupTab from './LineupTab'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const hooks = vi.hoisted(() => ({
  selection: {} as object, compositions: {} as Record<string, unknown>, archived: [] as unknown[],
}))
vi.mock('@/hooks/usePastLineups', () => ({ usePastLineups: () => hooks.archived }))
vi.mock('@/hooks/useSelection', () => ({ useSelection: () => hooks.selection }))
vi.mock('@/hooks/useCompositions', () => ({ useCompositions: () => hooks.compositions }))
const image = vi.hoisted(() => ({ build: vi.fn() }))
vi.mock('./compositionImage', async (actual) => ({
  ...(await actual<typeof import('./compositionImage')>()),
  buildCompositionImage: image.build,
}))

const ten = Array.from({ length: 10 }, (_, i) => `p${i + 1}`)
const user = userEvent.setup()

function compo(id: string, over: Partial<Composition> = {}): Composition {
  return {
    id, match_id: 'm1', title: `Compo ${id}`, author_player_id: 'p1',
    team_turquoise: ten.slice(0, 5), team_noire: ten.slice(5), signature: id, selection_signature: 's',
    is_final: false, created_at: '2026-12-14T08:00:00Z', voterIds: [], ...over,
  }
}

function mockHooks(compositions: Composition[], starters = ten,
  lockedAt: string | null = starters.length === 10 ? '2026-12-14T09:00:00Z' : null) {
  hooks.selection = { loading: false, published: { starters, substitutes: [] }, lockedAt }
  const api = {
    loading: false,
    compositions,
    propose: vi.fn(async () => ({ duplicate: false })),
    suggestPast: vi.fn(async () => 0),
    restorePast: vi.fn(async () => 1),
    invertFinal: vi.fn(async () => {}),
    toggleVote: vi.fn(async () => {}),
    setFinal: vi.fn(async () => {}),
    unsetFinal: vi.fn(async () => {}),
    archive: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
  }
  hooks.compositions = api
  return api
}

const card = (title: string) => screen.getByRole('heading', { name: title }).closest('section')!
const renderTab = () => render(<ToastProvider><LineupTab /></ToastProvider>)

const asAdmin = (now = '2026-12-14T10:00:00Z') =>
  setApp({ me: me({ id: 'p1', is_admin: true }), roster: roster(ten.map((id) => player(id))),
    week: { match: match(), now: new Date(now) } })
const asMember = (id = 'p2') =>
  setApp({ me: me({ id, is_admin: false }), roster: roster(ten.map((p) => player(p))) })

beforeEach(() => {
  hooks.archived = []
  asAdmin()
  image.build.mockRejectedValue(new Error('pas de canvas dans jsdom'))
  Object.assign(URL, { createObjectURL: () => 'blob:compo', revokeObjectURL: () => {} })
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Compos : avant la compo définitive', () => {
  it('ouvre l’éditeur seulement quand les 10 sont publiés', () => {
    mockHooks([], ten.slice(0, 8))
    renderTab()
    expect(screen.getByText(/complets et verrouillés .*8\/10/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Proposer' })).toBeNull()
  })

  it('065 : 10 publiés mais pas verrouillés, compos visibles sans vote ni définitive', () => {
    mockHooks([compo('a')], ten, null)
    renderTab()
    expect(screen.getByText(/Les compos s’ouvrent quand un admin verrouille les 10/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Proposer' })).toBeNull()
    const c = within(card('Compo a'))
    expect(c.queryByRole('button', { name: /Voter/ })).toBeNull()
    expect(c.queryByRole('button', { name: /Compo définitive/ })).toBeNull()
  })

  it('montre le maillot de chaque équipe dans l’éditeur et sur les compos', () => {
    mockHooks([compo('a')])
    const { container } = renderTab()
    expect(screen.getByRole('heading', { name: 'Turquoises' }).querySelector('svg[data-tone="turquoise"]')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Noirs' }).querySelector('svg[data-tone="noire"]')).toBeTruthy()
    const teams = within(card('Compo a'))
    expect(teams.getByRole('list', { name: 'Turquoises' }).querySelector('svg[data-tone="turquoise"]')).toBeTruthy()
    expect(teams.getByRole('list', { name: 'Noirs' }).querySelector('svg[data-tone="noire"]')).toBeTruthy()
    expect(within(teams.getByRole('list', { name: 'Turquoises' })).getAllByRole('listitem')).toHaveLength(5)
    expect(container.querySelectorAll('svg[data-tone]').length).toBe(4)
  })

  it('aide repliée : « Comment ça marche ? » l’affiche puis la referme', async () => {
    asMember()
    mockHooks([])
    renderTab()
    const help = /compo définitive choisie, un admin pourra encore inverser les couleurs/
    expect(screen.queryByText(help)).toBeNull()
    const toggle = screen.getByRole('button', { name: 'Comment ça marche ?' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await user.click(toggle)
    expect(screen.getByText(help)).toBeTruthy()
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText(/match terminé, s’il a été jugé équilibré, un admin peut archiver la compo définitive et le score/)).toBeTruthy()
    expect(screen.queryByText(/archiver le match le soir même/)).toBeNull()
    await user.click(toggle)
    expect(screen.queryByText(help)).toBeNull()
  })

  it('aide : rappelle d’archiver le soir même si le vote homme du match est activé', async () => {
    asMember()
    mockHooks([])
    renderTab()
    const help = /il faut donc archiver le match le soir même, sinon personne ne pourra voter/
    await user.click(screen.getByRole('button', { name: 'Comment ça marche ?' }))
    expect(screen.queryByText(help)).toBeNull()
    cleanup()
    Object.assign(asMember().group, { mvp_vote_enabled: true })
    mockHooks([])
    renderTab()
    await user.click(screen.getByRole('button', { name: 'Comment ça marche ?' }))
    expect(screen.getByText(help)).toBeTruthy()
  })

  it('propose une compo à partir des 10 publiés', async () => {
    const api = mockHooks([])
    renderTab()
    await user.click(screen.getByRole('button', { name: 'Proposer' }))
    expect(api.propose).toHaveBeenCalledOnce()
    const [teams] = api.propose.mock.calls[0] as unknown as [{ turquoise: string[]; noire: string[] }]
    expect([...teams.turquoise, ...teams.noire].sort()).toEqual([...ten].sort())
    expect(await screen.findByText(/^Compo proposée, sans vote/)).toBeTruthy()
  })

  it('prévient quand la répartition existe déjà : proposer = voter pour elle', async () => {
    asMember('p2')
    // L'éditeur démarre en alternance : p1, p3, p5… contre p2, p4…
    const odd = ten.filter((_, i) => i % 2 === 0)
    const even = ten.filter((_, i) => i % 2 === 1)
    const api = mockHooks([compo('a', { title: 'Compo de Chris 1', team_turquoise: odd, team_noire: even, voterIds: ['p1'] })])
    api.propose.mockResolvedValue({ duplicate: true })
    renderTab()
    await user.click(screen.getByRole('button', { name: 'Comment ça marche ?' }))
    expect(screen.getByText(/tu votes pour elle au lieu d’en créer une nouvelle/)).toBeTruthy()
    expect(screen.getByText(/existe déjà : « Compo de Chris 1 » \(1 vote\)/)).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: 'Titre de la compo' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Voter pour cette compo' }))
    expect(api.propose).toHaveBeenCalledOnce()
    expect(await screen.findByText(/existait déjà \(« Compo de Chris 1 »\) : ton vote y a été ajouté/)).toBeTruthy()
    cleanup()

    mockHooks([compo('a', { title: 'Compo de Chris 1', team_turquoise: odd, team_noire: even, voterIds: ['p2'] })])
    renderTab()
    expect(screen.getByRole('button', { name: 'Déjà voté' })).toHaveProperty('disabled', true)
    cleanup()

    // Maillots inversés : même compo, on vote pour elle
    const flippedApi = mockHooks([compo('a', { title: 'Compo de Chris 1', team_turquoise: even, team_noire: odd })])
    renderTab()
    expect(screen.getByText(/existe déjà : « Compo de Chris 1 » \(0 vote\)/)).toBeTruthy()
    expect(screen.getByText('Les couleurs des maillots y sont inversées.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Voter pour cette compo' }))
    expect(flippedApi.toggleVote).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
    expect(flippedApi.propose).not.toHaveBeenCalled()
    expect(await screen.findByText(/Ton vote a été ajouté à « Compo de Chris 1 » \(couleurs inversées\)/)).toBeTruthy()
  })

  it('compo définitive : l’admin peut inverser les couleurs, pas un membre', async () => {
    const api = mockHooks([compo('a', { is_final: true })])
    renderTab()
    await user.click(within(card('Compo a')).getByRole('button', { name: 'Inverser les couleurs' }))
    expect(api.invertFinal).toHaveBeenCalledWith('a')
    expect(await screen.findByText('Couleurs inversées')).toBeTruthy()
    cleanup()

    asMember('p2')
    mockHooks([compo('a', { is_final: true })])
    renderTab()
    expect(within(card('Compo a')).queryByRole('button', { name: 'Inverser les couleurs' })).toBeNull()
  })

  it('permet de voter, et l’admin peut choisir la compo définitive', async () => {
    const api = mockHooks([compo('a', { voterIds: ['p1'] }), compo('b')])
    renderTab()
    const a = card('Compo a')
    const vote = within(a).getByRole('button', { name: /Voté/ })
    expect(vote.getAttribute('aria-pressed')).toBe('true')
    await user.click(vote)
    expect(api.toggleVote).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))

    await user.click(within(card('Compo b')).getByRole('button', { name: /Compo définitive/ }))
    expect(api.setFinal).toHaveBeenCalledWith('b')
    expect(await screen.findByText('Compo définitive enregistrée : les votes sont fermés')).toBeTruthy()
  })

  it('n’autorise pas une compo dont les joueurs ne sont plus les 10', () => {
    const outdated = compo('a', { team_noire: ['p6', 'p7', 'p8', 'p9', 'p11'] })
    mockHooks([outdated])
    renderTab()
    const a = card('Compo a')
    expect(within(a).getByText('Joueurs modifiés')).toBeTruthy()
    expect(within(a).queryByRole('button', { name: /Compo définitive/ })).toBeNull()
  })

  it('un membre ne peut pas choisir la compo définitive, ni supprimer celle d’un autre', () => {
    asMember('p2')
    mockHooks([compo('a', { author_player_id: 'p1' }), compo('b', { author_player_id: 'p2' })])
    renderTab()
    expect(screen.queryByRole('button', { name: /Compo définitive/ })).toBeNull()
    expect(within(card('Compo a')).queryByRole('button', { name: 'Supprimer la compo' })).toBeNull()
    expect(within(card('Compo b')).getByRole('button', { name: 'Supprimer la compo' })).toBeTruthy()
  })

  it('limite un membre à 3 propositions de compo, pas l’admin', async () => {
    asMember('p2')
    const mineAt = (n: number) => Array.from({ length: n }, (_, i) => compo(`m${i}`, { author_player_id: 'p2' }))
    mockHooks([compo('a', { author_player_id: 'p1' }), ...mineAt(2)])
    const { unmount } = renderTab()
    expect(screen.getByText('Encore 1 proposition possible sur 3.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Proposer' })).toHaveProperty('disabled', false)
    unmount()

    const api = mockHooks(mineAt(3))
    renderTab()
    expect(screen.getByText(/Tu as déjà proposé 3 compos/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Proposer' }))
    expect(api.propose).not.toHaveBeenCalled()
    cleanup()

    asAdmin()
    mockHooks(Array.from({ length: 5 }, (_, i) => compo(`b${i}`, { author_player_id: 'p1' })))
    renderTab()
    expect(screen.getByRole('button', { name: 'Proposer' })).toHaveProperty('disabled', false)
    expect(screen.queryByText(/proposition.* possible/)).toBeNull()
  })

  it('demande confirmation avant de supprimer une compo, avec son nom et les votes perdus', async () => {
    const api = mockHooks([compo('a', { title: 'Compo de Maxime 2', voterIds: ['p1', 'p2', 'p3'] })])
    renderTab()
    const trash = within(card('Compo de Maxime 2')).getByRole('button', { name: 'Supprimer la compo' })
    await user.click(trash)
    const dialog = screen.getByRole('alertdialog', { name: 'Supprimer la compo ?' })
    expect(dialog.textContent).toContain('« Compo de Maxime 2 »')
    expect(dialog.textContent).toContain('3 votes seront perdus.')
    expect(dialog.textContent).toContain('C’est irréversible.')

    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }))
    expect(api.remove).not.toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog')).toBeNull()

    await user.click(trash)
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Supprimer' }))
    expect(api.remove).toHaveBeenCalledWith('a')
  })
})

describe('Compos : compo définitive choisie', () => {
  it('ferme les votes et les nouvelles propositions', () => {
    mockHooks([compo('a', { is_final: true }), compo('b')])
    renderTab()
    expect(screen.getByText(/La compo définitive est choisie/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Proposer' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Voter|Voté/ })).toBeNull()
    expect(within(card('Compo a')).getByText('Composition définitive')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Autres compos proposées (1)' })).toBeTruthy()
    // Une seule compo définitive : plus de bouton pour en choisir une autre
    expect(within(card('Compo b')).queryByRole('button', { name: /Compo définitive/ })).toBeNull()
  })

  it('l’admin peut l’annuler pour rouvrir les votes', async () => {
    const api = mockHooks([compo('a', { is_final: true })])
    renderTab()
    expect(screen.getByText(/Tu peux l’annuler pour les rouvrir/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Annuler la compo définitive/ }))
    expect(api.unsetFinal).toHaveBeenCalledWith('a')
    expect(await screen.findByText('Compo définitive annulée : les votes sont rouverts')).toBeTruthy()
  })

  it('un membre ne peut pas l’annuler', () => {
    asMember()
    mockHooks([compo('a', { is_final: true })])
    renderTab()
    expect(screen.queryByText(/Tu peux l’annuler/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Annuler la compo définitive/ })).toBeNull()
  })

  it('affiche une erreur si l’annulation échoue', async () => {
    const api = mockHooks([compo('a', { is_final: true })])
    api.unsetFinal.mockRejectedValueOnce(new Error('Le match a commencé'))
    renderTab()
    await user.click(screen.getByRole('button', { name: /Annuler la compo définitive/ }))
    expect(await screen.findByText('Le match a commencé')).toBeTruthy()
  })
})

describe('Compos : après le coup d’envoi', () => {
  it('propose le bouton Partager tant que le match n’est pas terminé', () => {
    mockHooks([compo('a')])
    renderTab()
    expect(within(card('Compo a')).getByRole('link', { name: 'Partager' })).toBeTruthy()
  })

  it('partage l’image de la compo quand le téléphone sait partager un fichier', async () => {
    const file = new File(['png'], 'compo.png', { type: 'image/png' })
    image.build.mockResolvedValue(file)
    const share = vi.fn(async () => {})
    Object.assign(navigator, { canShare: () => true, share })
    try {
      mockHooks([compo('a')])
      renderTab()
      const button = await within(card('Compo a')).findByRole('button', { name: 'Partager' })
      const [data] = image.build.mock.calls[0] as [{ title: string; teams: { label: string; players: string[] }[] }]
      expect(data.title).toBe('Compo a')
      expect(data.teams.map((t) => t.label)).toEqual(['Turquoises', 'Noirs'])
      expect(data.teams[0]?.players).toHaveLength(5)
      await user.click(button)
      expect(share).toHaveBeenCalledWith({ files: [file] })
    } finally {
      delete (navigator as Partial<Navigator>).canShare
      delete (navigator as Partial<Navigator>).share
    }
  })

  it('partage la compo définitive avec le message « Voici la compo définitive pour le … »', async () => {
    const file = new File(['png'], 'compo.png', { type: 'image/png' })
    image.build.mockResolvedValue(file)
    const share = vi.fn(async () => {})
    Object.assign(navigator, { canShare: () => true, share })
    try {
      mockHooks([compo('a', { is_final: true })])
      renderTab()
      await user.click(await within(card('Compo a')).findByRole('button', { name: 'Partager' }))
      const [data] = image.build.mock.calls.at(-1) as [{ title: string }]
      expect(data.title).toBe('Composition définitive')
      expect(share).toHaveBeenCalledWith({ files: [file], text: 'Voici la compo définitive pour le mercredi 16 décembre' })
    } finally {
      delete (navigator as Partial<Navigator>).canShare
      delete (navigator as Partial<Navigator>).share
    }
  })

  it('sans partage de fichier, garde le message texte et propose de télécharger l’image', async () => {
    image.build.mockResolvedValue(new File(['png'], 'compo.png', { type: 'image/png' }))
    mockHooks([compo('a')])
    renderTab()
    const download = await within(card('Compo a')).findByRole('link', { name: 'Image' })
    expect(download.getAttribute('download')).toBe('compo.png')
    expect(within(card('Compo a')).getByRole('link', { name: 'Partager' }).getAttribute('href')).toContain('wa.me')
  })

  it('prévient clairement et ouvre le message texte si le partage de l’image échoue', async () => {
    image.build.mockResolvedValue(new File(['png'], 'compo.png', { type: 'image/png' }))
    const share = vi.fn(async () => { throw new DOMException('refusé', 'NotAllowedError') })
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window)
    Object.assign(navigator, { canShare: () => true, share })
    try {
      mockHooks([compo('a')])
      renderTab()
      await user.click(await within(card('Compo a')).findByRole('button', { name: 'Partager' }))
      expect(await screen.findByText(/Le partage de l’image a échoué/)).toBeTruthy()
      expect(open.mock.calls[0]?.[0]).toContain('wa.me')
    } finally {
      delete (navigator as Partial<Navigator>).canShare
      delete (navigator as Partial<Navigator>).share
    }
  })

  it('fige tout ; une fois le match joué, l’admin peut archiver', () => {
    asAdmin('2026-12-16T19:45:00Z')
    mockHooks([compo('a', { is_final: true })])
    renderTab()
    expect(screen.queryByRole('button', { name: /Annuler la compo définitive/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Supprimer la compo' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Archiver dans l’Historique' })).toBeTruthy()
    expect(screen.queryByText('Partager')).toBeNull()
  })

  it('pas de bouton Archiver pour une compo non définitive', () => {
    asAdmin('2026-12-16T19:45:00Z')
    mockHooks([compo('a', { is_final: true }), compo('b')])
    renderTab()
    expect(within(card('Compo a')).getByRole('button', { name: 'Archiver dans l’Historique' })).toBeTruthy()
    expect(within(card('Compo b')).queryByRole('button', { name: 'Archiver dans l’Historique' })).toBeNull()
  })

  it('match déjà dans l’Historique : plus de bouton Archiver', () => {
    asAdmin('2026-12-16T19:45:00Z')
    mockHooks([compo('a', { is_final: true })])
    hooks.archived = [{ id: 'h1', match_id: 'm1', played_at: '2026-12-16T18:30:00Z', turquoise: [], noire: [],
      score_turquoise: 3, score_noire: 2 }]
    renderTab()
    expect(screen.queryByRole('button', { name: 'Archiver dans l’Historique' })).toBeNull()
  })
})

describe('Compos : compo déjà jouée avec les mêmes 10', () => {
  const archive = (over: object = {}) => ({
    id: 'h1', match_id: 'old', played_at: '2026-12-02T18:30:00Z',
    turquoise: ten.slice(5).map((key) => ({ key, name: key })),
    noire: ten.slice(0, 5).map((key) => ({ key, name: key })),
    score_turquoise: 4, score_noire: 2, ...over,
  })

  it('demande au serveur de l’ajouter au nom du système, une seule fois', async () => {
    hooks.archived = [archive()]
    const api = mockHooks([])
    const { rerender } = renderTab()
    rerender(<ToastProvider><LineupTab /></ToastProvider>)
    await vi.waitFor(() => expect(api.suggestPast).toHaveBeenCalledTimes(1))
    expect(screen.queryByText(/Déjà jouée/)).toBeNull()
  })

  it('montre la compo du système avec la date et le score, maillots inversés compris', () => {
    hooks.archived = [archive()]
    const api = mockHooks([compo('s', { title: 'Compo du 02/12/2026', author_player_id: null, is_system: true })])
    renderTab()
    const system = card('Compo du 02/12/2026')
    expect(within(system).getByText('Proposée par le système')).toBeTruthy()
    // Turquoises de cette compo = Noirs du 2 décembre : score vu de ce côté
    expect(within(system).getByText(/Déjà jouée le mer\. 2 déc\. · 2-4/)).toBeTruthy()
    expect(within(system).getByText('0 vote')).toBeTruthy()
    expect(api.suggestPast).not.toHaveBeenCalled()
  })

  it('si la base n’est pas à jour, l’affiche quand même et voter la propose', async () => {
    hooks.archived = [archive()]
    asMember()
    const api = mockHooks([])
    api.suggestPast.mockRejectedValue(new Error('fonction inconnue'))
    renderTab()
    const replay = (await screen.findByRole('heading', { name: 'Compo du 02/12/2026' })).closest('section')!
    expect(within(replay).getByText('Proposée par le système')).toBeTruthy()
    expect(within(replay).getByText(/Déjà jouée le mer\. 2 déc\. · 4-2/)).toBeTruthy()
    expect(within(replay).queryByRole('button', { name: 'Supprimer la compo' })).toBeNull()
    await user.click(within(replay).getByRole('button', { name: 'Voter' }))
    expect(api.propose).toHaveBeenCalledWith(
      { turquoise: ten.slice(5), noire: ten.slice(0, 5) }, 'Compo du 02/12/2026')
  })

  it('compo du système supprimée : l’admin peut la réafficher, pas un membre', async () => {
    hooks.archived = [archive()]
    const api = mockHooks([])
    renderTab()
    const restore = await screen.findByRole('button', { name: 'Réafficher la compo déjà jouée' })
    await user.click(restore)
    expect(api.restorePast).toHaveBeenCalledOnce()
    expect(await screen.findByText('Compo du système réaffichée')).toBeTruthy()
    cleanup()

    asMember()
    mockHooks([])
    renderTab()
    await new Promise((r) => setTimeout(r, 0))
    expect(screen.queryByRole('button', { name: /Réafficher/ })).toBeNull()
  })

  it('rien à ajouter après la compo définitive', async () => {
    hooks.archived = [archive()]
    const api = mockHooks([compo('b', { is_final: true })])
    renderTab()
    await new Promise((r) => setTimeout(r, 0))
    expect(api.suggestPast).not.toHaveBeenCalled()
  })
})

describe('Compos avec invités', () => {
  it('affiche des compos qui contiennent des invités sans planter', () => {
    const starters = [...ten.slice(0, 8), 'guest:Baptiste', 'guest:Pote de Nico']
    asAdmin()
    mockHooks([
      compo('c1', { team_turquoise: [...ten.slice(0, 4), 'guest:Baptiste'], team_noire: [...ten.slice(4, 8), 'guest:Pote de Nico'] }),
      compo('c2', { team_turquoise: [ten[0]!, ten[5]!, ten[2]!, ten[7]!, 'guest:Baptiste'], team_noire: [ten[4]!, ten[1]!, ten[6]!, ten[3]!, 'guest:Pote de Nico'] }),
    ], starters)
    renderTab()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(card('Compo c1')).toBeTruthy()
    expect(card('Compo c2')).toBeTruthy()
  })
})
