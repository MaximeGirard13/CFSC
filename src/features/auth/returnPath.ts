// Onglet demandé avant la connexion (ex. lien WhatsApp vers /dispos) :
// la connexion Google ou le lien de confirmation par email ramènent à la racine,
// on rouvre ensuite l'onglet mémorisé.
const KEY = 'fdm.returnPath'
const MAX_AGE_MS = 60 * 60 * 1000

/** Adresses qu'on accepte de rouvrir (jamais d'adresse externe) */
const ALLOWED = ['/dispos', '/les-10', '/compos', '/historique', '/stats', '/trajet', '/compte']

export function rememberReturnPath(pathname: string, now = Date.now()) {
  if (!ALLOWED.includes(pathname)) return
  localStorage.setItem(KEY, JSON.stringify({ path: pathname, at: now }))
}

/** Rend l'onglet mémorisé (une seule fois) s'il date de moins d'une heure */
export function takeReturnPath(now = Date.now()): string | null {
  const raw = localStorage.getItem(KEY)
  if (!raw) return null
  localStorage.removeItem(KEY)
  try {
    const { path, at } = JSON.parse(raw) as { path: unknown; at: unknown }
    if (typeof path !== 'string' || !ALLOWED.includes(path)) return null
    if (typeof at !== 'number' || now - at > MAX_AGE_MS) return null
    return path
  } catch {
    return null
  }
}

/** Lien absolu vers un onglet de l'appli, à partager */
export const appLink = (path: string) => `${window.location.origin}${path}`
