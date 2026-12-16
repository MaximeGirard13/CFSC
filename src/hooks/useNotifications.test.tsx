// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotificationCenter } from '@/components/layout/NotificationCenter'
import { me, setApp, TZ } from '@/test/mockApp'
import type { NotificationRow, NotificationType } from '@/types/database.types'
import { describeNotification, isWanted, NOTIFICATION_LABELS, useNotifications } from './useNotifications'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

const mocks = vi.hoisted(() => ({
  feed: { data: undefined as NotificationRow[] | undefined },
  update: vi.fn(),
  eq: vi.fn(async () => ({ data: null, error: null })),
  showNotification: vi.fn(async () => {}),
  pushEnabledHere: vi.fn(() => false),
  claimPushSubscription: vi.fn(async (_playerId: string) => {}),
}))
vi.mock('./useRealtimeQuery', () => ({
  useRealtimeQuery: () => ({ data: mocks.feed.data, loading: false, refresh: async () => {} }),
}))
vi.mock('@/lib/supabase', async (original) => ({
  ...(await original<typeof import('@/lib/supabase')>()),
  supabase: { from: () => ({ update: (values: unknown) => (mocks.update(values), { eq: mocks.eq }) }) },
}))
vi.mock('@/services/notifier', () => ({ showNotification: mocks.showNotification }))
vi.mock('@/services/push', () => ({ pushEnabledHere: mocks.pushEnabledHere, claimPushSubscription: mocks.claimPushSubscription }))

function notif(id: string, type: NotificationType, created_at: string, payload: NotificationRow['payload'] = {}) {
  return { id, group_id: 'g1', match_id: 'm1', type, payload, created_at } as NotificationRow
}
const selection = notif('n1', 'selection_published', '2026-12-14T09:00:00Z', { starters: 10 })
const final = notif('n2', 'composition_final', '2026-12-14T10:00:00Z', { title: 'Les costauds' })
const old = notif('n0', 'availability_opened', '2026-11-30T09:00:00Z', { scheduled_at: '2026-12-02T18:30:00Z' })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.pushEnabledHere.mockReturnValue(false)
  mocks.feed.data = undefined
})
afterEach(cleanup)

describe('describeNotification', () => {
  it('décrit chaque type en français', () => {
    expect(describeNotification(selection, TZ)).toEqual({
      title: 'Les 10 sont publiés', body: 'Va voir si tu es dans la liste ! Les compos ouvriront quand un admin aura verrouillé les 10.',
    })
    expect(describeNotification({ ...selection, payload: { starters: 7 } }, TZ).body)
      .toBe('Va voir si tu es dans la liste ! Il manque 3 joueurs pour atteindre 10.')
    expect(describeNotification({ ...selection, payload: { starters: 9 } }, TZ).body)
      .toBe('Va voir si tu es dans la liste ! Il manque 1 joueur pour atteindre 10.')
    expect(describeNotification({ ...selection, payload: {} }, TZ).body).toBe('Va voir si tu es dans la liste !')
    // 065 : publiés et verrouillés en une fois, compos ouvertes au verrouillage
    expect(describeNotification({ ...selection, payload: { starters: 10, locked: true } }, TZ)).toEqual({
      title: 'Les 10 sont publiés et verrouillés',
      body: 'Va voir si tu es dans la liste ! Les compos sont ouvertes : propose ta compo ou vote dans l’onglet Compos.',
    })
    expect(describeNotification({ ...selection, payload: { starters: 10, locked: true, revote: true } }, TZ).body)
      .toMatch(/votes repartent de zéro/)
    const opened = notif('n5', 'composition_revote', 'x', { opened: true })
    expect(describeNotification(opened, TZ).title).toBe('Les compos sont ouvertes')
    expect(describeNotification({ ...opened, payload: {} }, TZ).title).toBe('Vote à nouveau pour la compo')
    expect(describeNotification(final, TZ)).toEqual({ title: 'Compo définitive', body: '« Les costauds » a été retenue.' })
    expect(describeNotification(old, TZ).body).toMatch(/^Dis si tu viens au match du .*2 décembre.* à 19:30\.$/)
    const moved = notif('n3', 'match_rescheduled', 'x', { old: '2026-12-16T18:30:00Z', new: '2026-12-17T19:00:00Z' })
    expect(describeNotification(moved, TZ)).toEqual({ title: 'Match décalé', body: expect.stringMatching(/17 décembre.* à 20:00\.$/) })
    const cancelled = notif('n4', 'match_rescheduled', 'x', { old: '2026-12-16T18:30:00Z', cancelled: true })
    expect(describeNotification(cancelled, TZ)).toEqual({ title: 'Match annulé', body: expect.stringMatching(/16 décembre.* à 19:30 est annulé\.$/) })
    const restored = notif('n6', 'match_rescheduled', 'x', { old: '2026-12-16T18:30:00Z', new: '2026-12-16T18:30:00+00:00', cancelled: false })
    expect(describeNotification(restored, TZ)).toEqual({ title: 'Match rétabli', body: expect.stringMatching(/16 décembre.* à 19:30 a bien lieu finalement\.$/) })
  })
  it('décrit le rappel des dispos', () => {
    const reminder = notif('n5', 'availability_opened', 'x', { scheduled_at: '2026-12-16T18:30:00Z', reminder: true })
    expect(describeNotification(reminder, TZ)).toEqual({
      title: 'Rappel : donne ta dispo',
      body: expect.stringMatching(/^Tu n’as pas encore dit si tu viens au match du .*16 décembre.* à 19:30\.$/),
    })
  })
  it('décrit l’arrivée d’un membre', () => {
    expect(describeNotification({ type: 'member_joined', payload: { name: 'Paul Martin' } } as unknown as NotificationRow, TZ))
      .toEqual({ title: 'Nouveau membre', body: 'Paul Martin a rejoint le groupe.' })
  })

  it('rappelle aux admins d’archiver, avec le vote de l’homme du match s’il est activé (064)', () => {
    const reminder = (mvp: boolean) =>
      describeNotification({ type: 'archive_reminder', payload: { mvp } } as unknown as NotificationRow, TZ)
    expect(reminder(true)).toEqual({
      title: 'Match terminé : pense à l’archiver',
      body: 'Archive la compo et le score dans l’Historique (onglet Compos) pour ouvrir le vote de l’homme du match, jusqu’à minuit.',
    })
    expect(reminder(false).body).toBe('Archive la compo et le score dans l’Historique (onglet Compos).')
  })

  it('a un libellé de préférence pour chaque type', () => {
    expect(Object.keys(NOTIFICATION_LABELS).sort()).toEqual(
      ['archive_reminder', 'availability_opened', 'composition_final', 'composition_revote', 'match_rescheduled',
        'member_joined', 'member_left', 'profile_edited', 'selection_published'],
    )
  })

  it('chaque notification se coupe dans Mon compte, sauf la suppression du groupe (062)', () => {
    const off = Object.fromEntries(Object.keys(NOTIFICATION_LABELS).map((k) => [k, { push: false, email: false }]))
    for (const type of Object.keys(NOTIFICATION_LABELS)) {
      expect(isWanted(off, type as never)).toBe(false)
      expect(isWanted({}, type as never)).toBe(true)
    }
    expect(isWanted(off, 'group_deletion')).toBe(true)
  })
})

describe('useNotifications', () => {
  it('rattache l’abonnement push de ce téléphone au compte connecté', () => {
    renderHook(() => useNotifications(me(), TZ))
    expect(mocks.claimPushSubscription).toHaveBeenCalledWith(me().id)
  })

  it('compte les non lues depuis la dernière lecture', () => {
    mocks.feed.data = [final, selection, old]
    const { result } = renderHook(() => useNotifications(me(), TZ))
    expect(result.current.items).toHaveLength(3)
    expect(result.current.unreadCount).toBe(2)
  })

  it('n’affiche pas de notification système pour l’historique déjà chargé', () => {
    mocks.feed.data = [selection, old]
    renderHook(() => useNotifications(me(), TZ))
    expect(mocks.showNotification).not.toHaveBeenCalled()
  })

  it('affiche une notification système pour une nouveauté, avec l’onglet à ouvrir', () => {
    mocks.feed.data = [selection]
    const { rerender } = renderHook(() => useNotifications(me(), TZ))
    mocks.feed.data = [final, selection]
    rerender()
    expect(mocks.showNotification).toHaveBeenCalledOnce()
    expect(mocks.showNotification).toHaveBeenCalledWith(
      'Compo définitive', '« Les costauds » a été retenue.', 'n2', '/compos?match=m1', undefined,
    )
  })

  it('respecte la préférence push désactivée pour ce type', () => {
    const prefs = { ...me().notification_prefs, composition_final: { push: false, email: false } }
    mocks.feed.data = [selection]
    const { rerender } = renderHook(() => useNotifications(me({ notification_prefs: prefs }), TZ))
    mocks.feed.data = [final, selection]
    rerender()
    expect(mocks.showNotification).not.toHaveBeenCalled()
  })

  it('ne double pas une notification déjà envoyée en push sur cet appareil', () => {
    mocks.pushEnabledHere.mockReturnValue(true)
    mocks.feed.data = [selection]
    const { rerender } = renderHook(() => useNotifications(me(), TZ))
    mocks.feed.data = [final, selection]
    rerender()
    expect(mocks.showNotification).not.toHaveBeenCalled()
  })

  it('marque tout comme lu, seulement s’il y a des non lues', async () => {
    mocks.feed.data = [old]
    const { result, rerender } = renderHook(() => useNotifications(me(), TZ))
    await act(() => result.current.markAllRead())
    expect(mocks.update).not.toHaveBeenCalled()

    mocks.feed.data = [selection, old]
    rerender()
    await act(() => result.current.markAllRead())
    expect(mocks.update).toHaveBeenCalledWith({ notifications_read_at: expect.any(String) })
    expect(mocks.eq).toHaveBeenCalledWith('id', 'me')
  })
})

describe('Centre de notifications', () => {
  beforeEach(() => {
    // jsdom ne gère pas toujours <dialog>
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true }
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false }
  })

  function Where() {
    return <p data-testid="path">{useLocation().pathname}</p>
  }
  const renderCenter = () => render(
    <MemoryRouter initialEntries={['/']}>
      <NotificationCenter />
      <Routes><Route path="*" element={<Where />} /></Routes>
    </MemoryRouter>,
  )

  it('affiche le nombre de non lues et ouvre l’onglet de la notification touchée', async () => {
    const refreshSession = vi.fn(async () => {})
    setApp({ refreshSession })
    mocks.feed.data = [final, selection, old]
    renderCenter()
    const bell = screen.getByRole('button', { name: 'Notifications (2 non lues)' })
    await userEvent.click(bell)
    await userEvent.click(screen.getByRole('button', { name: /Les 10 sont publiés/ }))
    expect(screen.getByTestId('path').textContent).toBe('/les-10')
    expect(screen.queryByRole('heading', { name: 'Notifications' })).toBeNull()
    expect(mocks.update).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(refreshSession).toHaveBeenCalled())
  })

  it('mène à l’onglet Compos pour la compo définitive', async () => {
    setApp()
    mocks.feed.data = [final]
    renderCenter()
    await userEvent.click(screen.getByRole('button', { name: /Notifications/ }))
    await userEvent.click(screen.getByRole('button', { name: /Compo définitive/ }))
    expect(screen.getByTestId('path').textContent).toBe('/compos')
  })

  it('indique quand il n’y a rien', async () => {
    setApp()
    mocks.feed.data = []
    renderCenter()
    await userEvent.click(screen.getByRole('button', { name: 'Notifications (0 non lues)' }))
    expect(screen.getByText('Aucune notification pour le moment.')).toBeTruthy()
  })
})
