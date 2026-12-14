// Récupération après une mise à jour de l'appli.
// Après un déploiement, une page restée ouverte (ou servie depuis un vieux cache) peut réclamer
// des fichiers qui n'existent plus : sans garde-fou, l'écran reste noir jusqu'à ce que
// l'utilisateur vide son cache. Ici on vide les caches de l'appli et on recharge, une seule fois.

const RELOAD_KEY = 'fdm.recovery-reload'
/** Pas de deuxième rechargement automatique avant ce délai (évite une boucle infinie) */
export const RELOAD_COOLDOWN_MS = 60_000

/** Erreur typique d'un fichier de l'appli introuvable (version périmée) */
export function isStaleAssetError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch dynamically|ChunkLoadError|Loading (CSS )?chunk|Unable to preload CSS|MIME type/i
    .test(message)
}

/** Vrai si on peut encore recharger automatiquement (pas déjà fait dans la dernière minute) */
export function canAutoReload(storage: Pick<Storage, 'getItem'> = sessionStorage, now = Date.now()) {
  const last = Number(storage.getItem(RELOAD_KEY) ?? 0)
  return !(last > 0 && now - last < RELOAD_COOLDOWN_MS)
}

/** Vide les caches de l'appli, retire le service worker puis recharge la page */
export async function reloadFresh() {
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch { /* navigation privée : tant pis */ }
  try {
    const keys = await caches?.keys?.() ?? []
    await Promise.all(keys.map((key) => caches.delete(key)))
  } catch { /* pas de Cache API */ }
  try {
    const registrations = await navigator.serviceWorker?.getRegistrations?.() ?? []
    await Promise.all(registrations.map((r) => r.unregister()))
  } catch { /* pas de service worker */ }
  window.location.reload()
}

/** Recharge automatiquement une fois ; renvoie faux si on l'a déjà fait (on laisse l'utilisateur décider) */
export function tryAutoRecover(): boolean {
  if (!canAutoReload()) return false
  void reloadFresh()
  return true
}

/** À appeler au démarrage : un fichier de l'appli qui ne se charge plus déclenche la récupération */
export function installStaleAssetRecovery() {
  window.addEventListener('vite:preloadError', (event) => {
    if (tryAutoRecover()) event.preventDefault()
  })
}
