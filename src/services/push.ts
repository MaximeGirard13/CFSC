// Notifications push (téléphone, appli fermée) : abonnement de l'appareil
import { env } from '@/lib/env'
import { supabase, unwrap } from '@/lib/supabase'

const FLAG = 'fdm.push'

export const pushSupported = () =>
  typeof window !== 'undefined' && window.isSecureContext &&
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
export const isInstalled = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Vrai si cet appareil a activé le push : l'appli n'affiche alors pas la notification en double */
export const pushEnabledHere = () => localStorage.getItem(FLAG) === '1'

function applicationServerKey() {
  const base64 = env.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4))
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.ready)
}

/** Appareil déjà abonné ? */
export async function currentSubscription() {
  if (!pushSupported()) return null
  return (await registration()).pushManager.getSubscription()
}

export async function enablePush(playerId: string) {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications refusées par le navigateur : autorise-les dans les réglages du téléphone.')
  }
  const reg = await registration()
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey() }))
  const { endpoint, keys } = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  await unwrap(
    supabase.rpc('save_push_subscription', {
      p_player_id: playerId, p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth,
      p_user_agent: navigator.userAgent,
    }),
  )
  localStorage.setItem(FLAG, '1')
}

/**
 * Un abonnement push appartient à un seul appareil, donc à une seule fiche. Quand on change de compte
 * sur le même téléphone, l'abonnement restait lié à l'ancien compte : les notifications du nouveau
 * compte n'arrivaient pas. On le rattache à la fiche connectée, sans redemander l'autorisation.
 */
export async function claimPushSubscription(playerId: string) {
  if (!pushSupported() || !pushEnabledHere() || Notification.permission !== 'granted') return
  const subscription = await currentSubscription()
  if (!subscription) return
  const { endpoint, keys } = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  await unwrap(
    supabase.rpc('save_push_subscription', {
      p_player_id: playerId, p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth,
      p_user_agent: navigator.userAgent,
    }),
  )
}

export async function disablePush() {
  const subscription = await currentSubscription()
  localStorage.removeItem(FLAG)
  if (!subscription) return
  await unwrap(supabase.rpc('delete_push_subscription', { p_endpoint: subscription.endpoint }))
  await subscription.unsubscribe()
}
