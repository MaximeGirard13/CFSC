// Notifications navigateur et préparation d'un email groupé (aucun serveur d'envoi)

export const notificationsSupported = () => typeof Notification !== 'undefined'

export async function requestNotificationPermission() {
  if (!notificationsSupported()) return false
  return (await Notification.requestPermission()) === 'granted'
}

export async function showNotification(title: string, body: string, tag: string, url = '/') {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  const options = { body, tag, icon: '/pwa-192x192.png', badge: '/badge-96x96.png', data: { url } }
  // Sur Android, seule la voie du Service Worker est autorisée
  const registration = await navigator.serviceWorker?.getRegistration()
  if (registration) await registration.showNotification(title, options)
  else new Notification(title, options)
}
