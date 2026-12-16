// Notifications push : chargé par le service worker principal (workbox importScripts)

// Onglet à ouvrir selon le type de notification (même table que notificationPath dans l'appli).
// Si la fonction send-push déployée est ancienne et n'envoie ni l'onglet ni le type,
// on le retrouve grâce au titre de la notification.
const PATHS_BY_TYPE = {
  composition_final: '/compos',
  selection_published: '/les-10',
  availability_opened: '/dispos',
  match_rescheduled: '/',
}
const PATHS_BY_TITLE = {
  'Compo définitive': '/compos',
  'Les 10 sont publiés': '/les-10',
  'Les dispos sont ouvertes': '/dispos',
}

const ID = /^[0-9a-f-]{36}$/i

function notificationUrl(data) {
  const url = tabUrl(data)
  // Groupe de la notification : l'appli l'ouvre même si un autre groupe était affiché
  if (typeof data.group !== 'string' || !ID.test(data.group)) return url
  return `${url}${url.includes('?') ? '&' : '?'}group=${data.group}`
}

function tabUrl(data) {
  const path = typeof data.url === 'string' && data.url.startsWith('/') && data.url !== '/'
    ? data.url
    : PATHS_BY_TYPE[data.type] || PATHS_BY_TITLE[data.title] || '/'
  if (path.includes('?')) return path
  // Match concerné : envoyé par send-push, sinon retrouvé par l'appli grâce à la notification (tag)
  if (typeof data.match === 'string' && ID.test(data.match)) return `${path}?match=${data.match}`
  if (typeof data.tag === 'string' && ID.test(data.tag)) return `${path}?notif=${data.tag}`
  return path
}
self.notificationUrl = notificationUrl

// Grande icône : le logo du groupe envoyé par la fonction send-push (adresse https),
// sinon le logo de l'appli. La petite icône (badge, barre d'état Android) reste un dessin
// blanc sur fond transparent inspiré de l'écusson : Android ne garde que sa silhouette.
function notificationIcon(data) {
  return typeof data.icon === 'string' && data.icon.startsWith('https://') ? data.icon : '/pwa-192x192.png'
}
self.notificationIcon = notificationIcon

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Classico Social Club', {
      body: data.body || '',
      tag: data.tag,
      icon: notificationIcon(data),
      badge: '/badge-96x96.png',
      data: { url: notificationUrl(data) },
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

// Ancien cache des pages (versions d'avant le 14/12/2026) : il pouvait resservir une page
// d'une version supprimée du serveur, d'où une page noire. On le supprime.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.delete('pages'))
})
