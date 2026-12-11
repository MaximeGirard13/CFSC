// Notifications push : chargé par le service worker principal (workbox importScripts)

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Five du Mercredi', {
      body: data.body || '',
      tag: data.tag,
      icon: '/pwa-192x192.png',
      badge: '/badge-96x96.png',
      data: { url: data.url || '/' },
    }),
  )
})

// Toucher la notification ouvre l'onglet concerné : appli déjà ouverte (on lui demande de changer de page)
// ou fermée (on l'ouvre directement sur la bonne adresse)
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      for (const client of windows) {
        if ('focus' in client) {
          const focused = await client.focus()
          focused.postMessage({ type: 'navigate', url })
          return
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
