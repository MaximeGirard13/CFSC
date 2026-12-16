// Le service worker des notifications push (public/push-sw.js) : onglet ouvert au toucher
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

type Handler = (event: Record<string, unknown>) => void

function loadWorker() {
  const handlers: Record<string, Handler> = {}
  const self = {
    addEventListener: (type: string, handler: Handler) => { handlers[type] = handler },
    registration: { showNotification: vi.fn(async () => {}) },
    clients: { matchAll: vi.fn(async () => [] as unknown[]), openWindow: vi.fn(async () => null) },
    notificationUrl: undefined as unknown as (data: Record<string, unknown>) => string,
    notificationIcon: undefined as unknown as (data: Record<string, unknown>) => string,
  }
  runInNewContext(readFileSync('public/push-sw.js', 'utf8'), { self })
  return { self, handlers }
}

const push = (handlers: Record<string, Handler>, data: unknown) => {
  let done: Promise<unknown> = Promise.resolve()
  handlers.push!({ data: { json: () => data, text: () => '' }, waitUntil: (p: Promise<unknown>) => { done = p } })
  return done
}

describe('Notifications push : onglet ouvert', () => {
  it('« Les 10 sont publiés » ouvre l’onglet Les 10, même sans adresse envoyée (ancienne fonction)', async () => {
    const { self, handlers } = loadWorker()
    await push(handlers, { title: 'Les 10 sont publiés', body: 'Va voir', tag: 'n1', url: '/' })
    expect(self.registration.showNotification).toHaveBeenCalledWith('Les 10 sont publiés',
      expect.objectContaining({ data: { url: '/les-10' } }))
  })

  it('utilise l’adresse, puis le type, puis le titre', () => {
    const { self } = loadWorker()
    expect(self.notificationUrl({ url: '/compos' })).toBe('/compos')
    expect(self.notificationUrl({ type: 'selection_published', url: '/' })).toBe('/les-10')
    expect(self.notificationUrl({ title: 'Les dispos sont ouvertes' })).toBe('/dispos')
    expect(self.notificationUrl({ title: 'Match décalé' })).toBe('/')
    expect(self.notificationUrl({ url: 'https://ailleurs.example' })).toBe('/')
  })

  it('ouvre le match concerné : envoyé par send-push, sinon retrouvé par la notification', () => {
    const { self } = loadWorker()
    const m = '11111111-2222-4333-8444-555555555555'
    const n = '99999999-2222-4333-8444-555555555555'
    expect(self.notificationUrl({ url: `/dispos?match=${m}` })).toBe(`/dispos?match=${m}`)
    expect(self.notificationUrl({ url: '/dispos', match: m, tag: n })).toBe(`/dispos?match=${m}`)
    expect(self.notificationUrl({ url: '/dispos', tag: n })).toBe(`/dispos?notif=${n}`)
    expect(self.notificationUrl({ title: 'Les dispos sont ouvertes', tag: 'pas-un-id' })).toBe('/dispos')
  })

  it('ajoute le groupe de la notification pour ouvrir le bon groupe', () => {
    const { self } = loadWorker()
    const m = '11111111-2222-4333-8444-555555555555'
    const g = '77777777-2222-4333-8444-555555555555'
    expect(self.notificationUrl({ url: `/dispos?match=${m}`, group: g })).toBe(`/dispos?match=${m}&group=${g}`)
    expect(self.notificationUrl({ url: '/', type: 'group_deletion', group: g })).toBe(`/?group=${g}`)
    expect(self.notificationUrl({ url: '/compos', group: 'pas-un-id' })).toBe('/compos')
  })

  it('appli fermée : toucher la notif l’ouvre directement sur Les 10', async () => {
    const { self, handlers } = loadWorker()
    let done: Promise<unknown> = Promise.resolve()
    handlers.notificationclick!({
      notification: { close: () => {}, data: { url: '/les-10' } },
      waitUntil: (p: Promise<unknown>) => { done = p },
    })
    await done
    expect(self.clients.openWindow).toHaveBeenCalledWith('/les-10')
  })

  it('appli ouverte : elle passe au premier plan et reçoit l’onglet à afficher', async () => {
    const { self, handlers } = loadWorker()
    const postMessage = vi.fn()
    const client = { focus: vi.fn(async () => ({ postMessage })) }
    self.clients.matchAll.mockResolvedValue([client])
    let done: Promise<unknown> = Promise.resolve()
    handlers.notificationclick!({
      notification: { close: () => {}, data: { url: '/les-10' } },
      waitUntil: (p: Promise<unknown>) => { done = p },
    })
    await done
    expect(postMessage).toHaveBeenCalledWith({ type: 'navigate', url: '/les-10' })
    expect(self.clients.openWindow).not.toHaveBeenCalled()
  })
})

describe('Notifications push : logo', () => {
  it('affiche le logo du groupe envoyé par la fonction, avec le badge inspiré de l’écusson', async () => {
    const { self, handlers } = loadWorker()
    const logo = 'https://projet.supabase.co/storage/v1/object/public/group-logos/g1/logo-1.jpg'
    await push(handlers, { title: 'Compo définitive', body: 'x', icon: logo })
    expect(self.registration.showNotification).toHaveBeenCalledWith('Compo définitive',
      expect.objectContaining({ icon: logo, badge: '/badge-96x96.png' }))
  })

  it('sans logo (ou adresse non https), garde le logo de l’appli', () => {
    const { self } = loadWorker()
    expect(self.notificationIcon({})).toBe('/pwa-192x192.png')
    expect(self.notificationIcon({ icon: 'http://exemple.fr/logo.jpg' })).toBe('/pwa-192x192.png')
  })
})
