// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyDraft, type Draft } from '@/domain/selection'
import '@/test/dialog'
import { match, me, player, roster, setApp } from '@/test/mockApp'
import { SelectionTab } from './SelectionTab'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const selection = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
const availabilities = vi.hoisted(() => ({ byPlayer: new Map<string, string>(), recordedAbsence: (_id: string): 'injured' | 'long_absent' | null | undefined => undefined }))
vi.mock('@/hooks/useSelection', () => ({ useSelection: () => selection.current }))
vi.mock('@/hooks/useAvailabilities', () => ({ useAvailabilities: () => availabilities }))
const compositions = vi.hoisted(() => ({ current: [] as { is_final: boolean; team_turquoise: string[]; team_noire: string[] }[] }))
vi.mock('@/hooks/useCompositions', () => ({ useCompositions: () => ({ compositions: compositions.current }) }))

const ids = Array.from({ length: 12 }, (_, i) => `p${i + 1}`)
const players = ids.map((id) => player(id))
const compo = (is_final: boolean) => ({ is_final, team_turquoise: ids.slice(0, 5), team_noire: ids.slice(5, 10) })
const user = userEvent.setup()

function mockSelection(over: {
  published?: Draft; saved?: Draft | null; publishedAt?: string; savedAt?: string; lockedAt?: string | null
} = {}) {
  const api = {
    loading: false,
    published: emptyDraft,
    publishedAt: undefined,
    saved: null,
    savedAt: undefined,
    publish: vi.fn(async () => {}),
    saveDraft: vi.fn(async () => {}),
    discardDraft: vi.fn(async () => {}),
    lockedAt: null,
    setLocked: vi.fn(async () => {}),
    ...over,
  }
  selection.current = api
  return api
}

const startersCard = () => screen.getByRole('heading', { name: /Les 10/ }).closest('section')!
const subsCard = () => screen.getByRole('heading', { name: /Remplaçants/ }).closest('section')!
const row = (card: HTMLElement, name: string) => within(card).getByText(name).closest('li')!

beforeEach(() => {
  availabilities.byPlayer = new Map(ids.map((id) => [id, 'available']))
  setApp({ me: me({ is_admin: true }), roster: roster(players) })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Sélection des 10 : membre', () => {
  beforeEach(() => setApp({ me: me({ is_admin: false }), roster: roster(players) }))

  it('indique que les 10 ne sont pas publiés', () => {
    mockSelection()
    render(<SelectionTab />)
    expect(screen.getByText('Les 10 ne sont pas encore publiés.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Publier' })).toBeNull()
  })

  it('montre aussi les joueurs sans statut ou indisponibles, sans bouton d’ajout', () => {
    availabilities.byPlayer = new Map([...ids.slice(0, 10).map((id) => [id, 'available'] as const), ['p11', 'unavailable']])
    mockSelection({ published: { starters: ids.slice(0, 10), substitutes: [] }, publishedAt: '2026-12-14T09:00:00Z' })
    render(<SelectionTab />)
    const card = screen.getByRole('heading', { name: 'Sans statut ou indisponibles (2)' }).closest('section')!
    expect(within(card).getByText('P11')).toBeTruthy()
    expect(within(card).getByText('P12')).toBeTruthy()
    expect(within(card).queryByRole('button')).toBeNull()
  })

  it('affiche les 10 publiés et la file, sans boutons d’édition ni partage WhatsApp', () => {
    mockSelection({
      published: { starters: ids.slice(0, 10), substitutes: ['p11'] },
      publishedAt: '2026-12-14T09:00:00Z',
    })
    render(<SelectionTab />)
    expect(within(startersCard()).getByText('10/10')).toBeTruthy()
    expect(within(subsCard()).getByText('P11')).toBeTruthy()
    // Le partage WhatsApp est réservé aux admins
    expect(screen.queryByRole('link', { name: 'Partager sur WhatsApp' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull()
    expect(screen.queryByLabelText('Nom de l’invité')).toBeNull()
  })

  it('ne propose aucun match quand la semaine est vide', () => {
    setApp({ week: { match: null, now: new Date() } })
    render(<SelectionTab />)
    expect(screen.getByText('Aucun match cette semaine.')).toBeTruthy()
  })
})

describe('Sélection des 10 : admin', () => {
  it('compose les 10 puis publie la sélection éditée', async () => {
    const api = mockSelection()
    render(<SelectionTab />)
    expect(screen.getByText('Pas encore publié')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Publier' }) as HTMLButtonElement).disabled).toBe(true)

    for (const _ of ids.slice(0, 10)) {
      await user.click(screen.getAllByRole('button', { name: 'Ajouter aux 10' })[0]!)
    }
    expect(within(startersCard()).getByText('10/10')).toBeTruthy()
    // Les 10 complets : plus d'ajout direct ni d'invité
    expect(screen.queryByRole('button', { name: 'Ajouter aux 10' })).toBeNull()
    expect(screen.queryByLabelText('Nom de l’invité')).toBeNull()

    await user.click(screen.getAllByRole('button', { name: '+ Remp.' })[0]!)
    expect(within(subsCard()).getByText('Remplaçants (1)')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Publier' }))
    expect(api.publish).toHaveBeenCalledWith({ starters: ids.slice(0, 10), substitutes: ['p11'] }, false)
  })

  it('065 : 10 titulaires dans le brouillon, « Publier et verrouiller » en une fois', async () => {
    const api = mockSelection({ saved: { starters: ids.slice(0, 10), substitutes: [] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    expect(screen.getByRole('list', { name: 'Étapes des 10' }).querySelector('[aria-current="step"]')?.textContent)
      .toMatch(/Brouillon/)
    await user.click(screen.getByRole('button', { name: 'Publier et verrouiller' }))
    expect(api.publish).toHaveBeenCalledWith({ starters: ids.slice(0, 10), substitutes: [] }, true)
  })

  it('065 : « Tout retirer » puis « Vider les 10 » réinitialise la liste publiée', async () => {
    compositions.current = [compo(false)]
    const api = mockSelection({ published: { starters: ids.slice(0, 10), substitutes: ['p11'] }, publishedAt: '2026-12-14T09:00:00Z' })
    render(<SelectionTab />)
    await user.click(screen.getByRole('button', { name: 'Tout retirer' }))
    expect(within(startersCard()).getByText('0/10')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Vider les 10' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toMatch(/Les 10 ne sont pas encore publiés/)
    expect(dialog.textContent).toMatch(/La compo proposée est effacée/)
    expect(dialog.textContent).toMatch(/Personne n’est prévenu/)
    await user.click(within(dialog).getByRole('button', { name: 'Vider les 10' }))
    expect(api.publish).toHaveBeenCalledWith({ starters: [], substitutes: [] })
    compositions.current = []
  })

  it('065 : brouillon incomplet, publication possible mais pas de verrouillage', () => {
    mockSelection({ saved: { starters: ids.slice(0, 7), substitutes: [] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    expect((screen.getByRole('button', { name: 'Publier' }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByRole('button', { name: 'Publier et verrouiller' })).toBeNull()
  })

  it('065 : publier les 10 incomplets garde les compos, la place du sortant attend un joueur', async () => {
    compositions.current = [compo(true), compo(false)]
    const api = mockSelection({ published: { starters: ids.slice(0, 10), substitutes: [] }, publishedAt: '2026-12-14T09:00:00Z',
      saved: { starters: ids.slice(0, 9), substitutes: [] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    await user.click(screen.getByRole('button', { name: 'Publier' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toMatch(/Publier les 10 incomplets/)
    expect(dialog.textContent).toMatch(/P10 sort, sans remplaçant pour l’instant/)
    expect(dialog.textContent).toMatch(/Les 2 compos sont gardées/)
    expect(dialog.textContent).toMatch(/La compo définitive est annulée/)
    await user.click(within(dialog).getByRole('button', { name: 'Publier' }))
    expect(api.publish).toHaveBeenCalledWith({ starters: ids.slice(0, 9), substitutes: [] }, false)
    compositions.current = []
  })

  it('remplacer un des 10 garde les compos : le nouveau prend la place du sortant', async () => {
    compositions.current = [compo(true), compo(false)]
    const published = { starters: ids.slice(0, 10), substitutes: [] }
    const swap = mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z',
      saved: { starters: [...ids.slice(0, 9), 'p11'], substitutes: [] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    await user.click(screen.getByRole('button', { name: 'Publier' }))
    const swapDialog = await screen.findByRole('alertdialog')
    expect(swapDialog.textContent).toMatch(/P11 remplace P10/)
    expect(swapDialog.textContent).toMatch(/Les 2 compos sont gardées/)
    expect(swapDialog.textContent).toMatch(/Tous les votes repartent de zéro/)
    expect(swapDialog.textContent).toMatch(/La compo définitive est annulée/)
    await user.click(within(swapDialog).getByRole('button', { name: 'Publier le remplacement' }))
    expect(swap.publish).toHaveBeenCalledOnce()
    cleanup()
  })

  it('joueur retiré sans remplaçant (9 titulaires) : le 10e ajouté prend sa place dans les compos', async () => {
    compositions.current = [compo(true)]
    const api = mockSelection({ published: { starters: ids.slice(0, 9), substitutes: [] }, publishedAt: '2026-12-14T09:00:00Z',
      saved: { starters: [...ids.slice(0, 9), 'p11'], substitutes: [] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    await user.click(screen.getByRole('button', { name: 'Publier' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toMatch(/P11 remplace P10/)
    await user.click(within(dialog).getByRole('button', { name: 'Publier le remplacement' }))
    expect(api.publish).toHaveBeenCalledOnce()
    cleanup()
  })

  it('prévient qu’une autre équipe (pas un simple remplacement) efface les compos', async () => {
    compositions.current = [compo(true), compo(false)]
    const published = { starters: ids.slice(0, 10), substitutes: [] }
    const api = mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z',
      saved: { starters: ids.slice(0, 5), substitutes: [] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    await user.click(screen.getByRole('button', { name: 'Publier' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toMatch(/les 2 compos proposées seront effacées, avec leurs votes, compo définitive comprise/)
    await user.click(within(dialog).getByRole('button', { name: 'Publier et effacer' }))
    expect(api.publish).toHaveBeenCalledOnce()
    cleanup()

    // Mêmes 10 dans un autre ordre : rien n'est effacé, pas de question
    const same = mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z',
      saved: { starters: [...ids.slice(0, 10)].reverse(), substitutes: ['p11'] }, savedAt: '2026-12-14T10:00:00Z' })
    render(<SelectionTab />)
    await user.click(screen.getByRole('button', { name: 'Publier' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(same.publish).toHaveBeenCalledOnce()
    compositions.current = []
  })

  it('propose à l’admin le partage WhatsApp juste au-dessus des Remplaçants', () => {
    mockSelection({
      published: { starters: ids.slice(0, 10), substitutes: ['p11'] },
      publishedAt: '2026-12-14T09:00:00Z',
    })
    render(<SelectionTab />)
    const share = screen.getByRole('link', { name: 'Partager sur WhatsApp' })
    expect(share.nextElementSibling).toBe(subsCard())
    expect(startersCard().compareDocumentPosition(share) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('ne propose pas le partage tant que les 10 ne sont pas publiés, même incomplets', async () => {
    mockSelection()
    render(<SelectionTab />)
    for (const _ of ids.slice(0, 7)) {
      await user.click(screen.getAllByRole('button', { name: 'Ajouter aux 10' })[0]!)
    }
    expect(screen.queryByRole('link', { name: 'Partager sur WhatsApp' })).toBeNull()
  })

  it('remplace un titulaire retiré par le premier remplaçant', async () => {
    mockSelection({
      published: { starters: ids.slice(0, 10), substitutes: ['p11', 'p12'] },
      publishedAt: '2026-12-14T09:00:00Z',
    })
    render(<SelectionTab />)
    await user.click(within(row(startersCard(), 'P3')).getByRole('button', { name: 'Retirer' }))
    expect(within(startersCard()).queryByText('P3')).toBeNull()
    expect(within(startersCard()).getByText('P11')).toBeTruthy()
    expect(within(subsCard()).getByText('Remplaçants (1)')).toBeTruthy()
    expect(screen.getByText('Modifications non enregistrées')).toBeTruthy()
    // Pas de partage tant que la modification n'est pas publiée
    expect(screen.queryByRole('link', { name: 'Partager sur WhatsApp' })).toBeNull()
  })

  it('réordonne la file et fait passer un remplaçant titulaire quand une place se libère', async () => {
    mockSelection({ published: { starters: ids.slice(0, 10), substitutes: ['p11', 'p12'] }, publishedAt: 'x' })
    render(<SelectionTab />)
    const p12 = row(subsCard(), 'P12')
    expect((within(p12).getByRole('button', { name: 'Descendre' }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(p12).getByRole('button', { name: 'Passer titulaire' }) as HTMLButtonElement).disabled).toBe(true)
    await user.click(within(p12).getByRole('button', { name: 'Monter' }))
    expect(within(subsCard()).getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      [expect.stringContaining('P12'), expect.stringContaining('P11')],
    )

    await user.click(within(row(startersCard(), 'P1')).getByRole('button', { name: 'Mettre remplaçant' }))
    expect(within(startersCard()).getByText('9/10')).toBeTruthy()
    await user.click(within(row(subsCard(), 'P11')).getByRole('button', { name: 'Passer titulaire' }))
    expect(within(startersCard()).getByText('P11')).toBeTruthy()
    expect(within(subsCard()).getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      [expect.stringContaining('P12'), expect.stringContaining('P1')],
    )
  })

  it('ajoute un invité comme titulaire, sans bouton « Mettre remplaçant »', async () => {
    mockSelection()
    render(<SelectionTab />)
    const input = screen.getByLabelText('Nom de l’invité')
    await user.type(input, '  Karim ')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))
    const guest = row(startersCard(), 'Karim (invité)')
    expect(within(guest).queryByRole('button', { name: 'Mettre remplaçant' })).toBeNull()
    expect((input as HTMLInputElement).value).toBe('')
  })

  it('retire automatiquement un blessé de la sélection publiée', () => {
    const injured = players.map((p) => (p.id === 'p2' ? { ...p, is_injured: true } : p))
    setApp({ me: me({ is_admin: true }), roster: roster(injured) })
    mockSelection({ published: { starters: ids.slice(0, 10), substitutes: ['p11'] }, publishedAt: 'x' })
    render(<SelectionTab />)
    expect(within(startersCard()).queryByText('P2')).toBeNull()
    expect(within(startersCard()).getByText('P11')).toBeTruthy()
    const absents = screen.getByRole('heading', { name: /Absents \/ Blessés \(1\)/ }).closest('section')!
    expect(within(absents).getByText('P2')).toBeTruthy()
  })

  it('signale un titulaire indisponible', () => {
    availabilities.byPlayer.set('p4', 'unavailable')
    mockSelection({ published: { starters: ids.slice(0, 10), substitutes: [] }, publishedAt: 'x' })
    render(<SelectionTab />)
    expect(within(row(startersCard(), 'P4')).getByText('Indisponible')).toBeTruthy()
  })

  it('enregistre un brouillon privé, puis peut l’abandonner après confirmation', async () => {
    const api = mockSelection({ published: { starters: ['p1'], substitutes: [] }, publishedAt: 'x' })
    const { rerender } = render(<SelectionTab />)
    await user.click(screen.getAllByRole('button', { name: 'Ajouter aux 10' })[0]!)
    await user.click(screen.getByRole('button', { name: 'Enregistrer le brouillon' }))
    expect(api.saveDraft).toHaveBeenCalledWith({ starters: ['p1', 'p2'], substitutes: [] })

    // Le brouillon revient du serveur : c'est lui qui sert de base
    const saved = mockSelection({
      published: { starters: ['p1'], substitutes: [] }, publishedAt: 'x',
      saved: { starters: ['p1', 'p2'], substitutes: [] }, savedAt: '2026-12-14T10:15:00Z',
    })
    rerender(<SelectionTab />)
    expect(within(startersCard()).getByText('P2')).toBeTruthy()
    expect(screen.getByText(/Brouillon enregistré le .* à 11:15/)).toBeTruthy()
    // Brouillon en cours : pas de partage WhatsApp
    expect(screen.queryByRole('link', { name: 'Partager sur WhatsApp' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Abandonner le brouillon' }))
    await user.click(screen.getByRole('button', { name: 'Garder le brouillon' }))
    expect(saved.discardDraft).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Abandonner le brouillon' }))
    expect(screen.getByRole('alertdialog', { name: 'Abandonner le brouillon ?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Abandonner' }))
    expect(saved.discardDraft).toHaveBeenCalledOnce()
  })

  it('place les boutons de publication au bas de la carte « Les 10 », sous la grille', async () => {
    mockSelection()
    render(<SelectionTab />)
    const status = within(startersCard()).getByText('Pas encore publié')
    // Grille des 10 → état du brouillon et boutons, dans la même carte
    const grid = within(startersCard()).getAllByRole('list').find((l) => l.getAttribute('aria-label') !== 'Étapes des 10')!
    expect(grid.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(startersCard()).getByRole('button', { name: 'Publier' })).toBeTruthy()
    // Plus d'encart séparé entre les remplaçants et le reste de l'effectif
    expect(within(subsCard()).queryByText('Pas encore publié')).toBeNull()

    const save = screen.getByRole('button', { name: 'Enregistrer le brouillon' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    await user.click(screen.getAllByRole('button', { name: 'Ajouter aux 10' })[0]!)
    expect(save.disabled).toBe(false)
  })

  it('fige la sélection une fois le match commencé', () => {
    setApp({
      me: me({ is_admin: true }), roster: roster(players),
      week: { match: match(), now: new Date('2026-12-16T19:00:00Z') },
    })
    mockSelection({ published: { starters: ids.slice(0, 10), substitutes: [] }, publishedAt: 'x' })
    render(<SelectionTab />)
    expect(screen.queryByRole('button', { name: 'Retirer' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Publier' })).toBeNull()
  })
})

describe('Cadenas des 10', () => {
  const published = { starters: ids.slice(0, 10), substitutes: ['p11'] }

  it('admin : verrouille les 10 publiés, avec une explication repliée', async () => {
    const api = mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z' })
    render(<SelectionTab />)
    expect(screen.queryByText(/C’est le cadenas qui ouvre les compos/)).toBeNull()
    await user.click(screen.getByRole('button', { name: /À quoi sert le cadenas/ }))
    expect(screen.getByText(/C’est le cadenas qui ouvre les compos/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Verrouiller' }))
    expect(api.setLocked).toHaveBeenCalledWith(true)
  })

  it('admin : verrouillé, plus aucun bouton d’édition mais déverrouillable', async () => {
    const api = mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z', lockedAt: '2026-12-15T09:00:00Z',
      saved: { starters: ids.slice(0, 3), substitutes: [] }, savedAt: '2026-12-15T08:00:00Z' })
    render(<SelectionTab />)
    expect(screen.getByText('Les 10 sont verrouillés')).toBeTruthy()
    // La version publiée est affichée, pas le brouillon
    expect(within(startersCard()).getByText('10/10')).toBeTruthy()
    expect(within(row(startersCard(), 'P1')).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Publier' })).toBeNull()
    expect(within(subsCard()).queryByRole('button')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Déverrouiller' }))
    expect(api.setLocked).toHaveBeenCalledWith(false)
  })

  it('admin : verrouillage seulement avec 10 titulaires publiés', () => {
    mockSelection({ published: { starters: ids.slice(0, 9), substitutes: [] }, publishedAt: '2026-12-14T09:00:00Z' })
    render(<SelectionTab />)
    expect((screen.getByRole('button', { name: 'Verrouiller' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Il faut 10 titulaires publiés pour verrouiller et ouvrir les compos.')).toBeTruthy()
  })

  it('admin : pas de cadenas tant que les 10 ne sont pas publiés', () => {
    mockSelection()
    render(<SelectionTab />)
    expect(screen.queryByRole('button', { name: 'Verrouiller' })).toBeNull()
  })

  it('membre : voit que les 10 sont verrouillés, sans bouton', () => {
    setApp({ me: me({ is_admin: false }), roster: roster(players) })
    mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z', lockedAt: '2026-12-15T09:00:00Z' })
    render(<SelectionTab />)
    expect(screen.getByText('Les 10 sont verrouillés')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /errouiller/ })).toBeNull()
  })

  it('membre : rien sur le cadenas quand c’est ouvert', () => {
    setApp({ me: me({ is_admin: false }), roster: roster(players) })
    mockSelection({ published, publishedAt: '2026-12-14T09:00:00Z' })
    render(<SelectionTab />)
    expect(screen.queryByText(/cadenas/)).toBeNull()
  })
})
