// Page servie par le service worker pour toute navigation (lien, notification, icône de l'appli).
//
// Cloudflare (html_handling « auto-trailing-slash ») répond à /index.html par une redirection 307
// vers /. Si la copie de la page manquait dans le cache du service worker (cache vidé par Android
// ou par le garde-fou de démarrage), Workbox la redemandait au serveur sous le nom index.html,
// recevait une réponse « redirigée » et la donnait au navigateur pour une navigation : Chrome la
// refuse et affiche « Ce site est inaccessible » (ERR_FAILED). Constaté le 17/12/2026 en touchant
// la notification « nouveau membre » (/admin?notif=…&group=…).
// On met donc la page en cache sous l'adresse / (jamais redirigée) et c'est elle qui sert de repli.
export const SW_NAVIGATE_FALLBACK = '/'

type ManifestEntry = { url: string; revision: string | null; size: number }

export function precacheIndexAsRoot<T extends ManifestEntry>(entries: T[]) {
  return {
    manifest: entries.map((entry) => (entry.url === 'index.html' ? { ...entry, url: SW_NAVIGATE_FALLBACK } : entry)),
    warnings: [] as string[],
  }
}
