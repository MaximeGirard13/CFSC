// Vidéos des matchs : l'appli ne stocke que des liens, et choisit comment les afficher.
import { localParts } from './weeks'

export type VideoSource =
  | { kind: 'youtube'; embed: string }
  | { kind: 'file' }
  | { kind: 'link' }

const FILE_EXTENSIONS = /\.(mp4|m4v|webm|mov)$/i

/** Lien https valide (le seul accepté par la base) */
export function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

function youtubeId(url: URL) {
  const host = url.hostname.replace(/^(www|m)\./, '')
  if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null
  if (host !== 'youtube.com') return null
  if (url.pathname === '/watch') return url.searchParams.get('v')
  const [, kind, id] = url.pathname.split('/')
  return kind && ['embed', 'shorts', 'live'].includes(kind) && id ? id : null
}

/**
 * Comment lire une vidéo :
 * - YouTube (non répertoriée par exemple) : lecteur intégré, sans cookie publicitaire ;
 * - fichier vidéo direct (.mp4…, ou lien de téléchargement Synology « fsdownload ») : lecteur du navigateur ;
 * - autre lien (page de partage du serveur) : bouton qui l'ouvre dans un nouvel onglet.
 */
export function videoSource(link: string): VideoSource {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return { kind: 'link' }
  }
  const id = youtubeId(url)
  if (id && /^[\w-]{6,20}$/.test(id)) return { kind: 'youtube', embed: `https://www.youtube-nocookie.com/embed/${id}` }
  if (FILE_EXTENSIONS.test(url.pathname) || url.pathname.includes('/fsdownload/')) return { kind: 'file' }
  return { kind: 'link' }
}

/** Libellé proposé pour la vidéo suivante : Terrain 3, caméras 1 et 2, parties 1 et 2 */
export function suggestLabel(count: number) {
  const camera = (count % 2) + 1
  const part = Math.floor(count / 2) + 1
  return `Terrain 3 · Caméra ${camera} · Partie ${part}`
}

/** Nom du dossier du jour sur le serveur vidéo du complexe : JJ_MM_AAAA (ex. 10_12_2026) */
export function videoFolderName(playedAt: string, timezone: string) {
  const [year, month, day] = localParts(playedAt, timezone).day.split('-')
  return `${day}_${month}_${year}`
}
