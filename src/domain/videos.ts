// Vidéos des matchs : l'appli ne stocke que des liens, et choisit comment les afficher.
import { localParts, toInstant } from './weeks'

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

/**
 * Tranche vidéo du complexe : les caméras enregistrent en continu, un fichier d'environ une heure,
 * nommé « Terrain 3 Camera 2-20261209-185958.mp4 » (caméra, date, heure de début, heure de Paris).
 */
export type Slice = { camera: number; start: string }

const SLICE_NAME = /Camera\s*(\d+)-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/i

/** Lit la caméra et l'heure de début dans un nom de fichier ou un lien (encodé ou non) */
export function parseSlice(text: string, timezone: string): Slice | null {
  let decoded = text
  try {
    decoded = decodeURIComponent(text)
  } catch { /* lien mal encodé : on cherche dans le texte brut */ }
  const m = SLICE_NAME.exec(decoded)
  if (!m) return null
  const [, camera, y, mo, d, h, mi, se] = m
  const start = new Date(toInstant(`${y}-${mo}-${d}`, `${h}:${mi}`, timezone)).getTime() + Number(se) * 1000
  return { camera: Number(camera), start: new Date(start).toISOString() }
}

/** Durée en « 30:02 » ou « 1:02:05 » */
export function formatClock(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

const hourLabel = (iso: string, timezone: string) => localParts(iso, timezone).time.replace(':', 'h')

/**
 * Situe une tranche par rapport au match :
 * - seek : où commencer la lecture dans le fichier pour tomber sur le coup d'envoi (0 si la tranche démarre pendant le match) ;
 * - matchAt : à quel moment du match correspond le début de la tranche (0 si elle démarre avant).
 */
export function sliceTiming(slice: Slice, kickoff: string) {
  const delta = (new Date(kickoff).getTime() - new Date(slice.start).getTime()) / 1000
  return { seek: Math.max(0, delta), matchAt: Math.max(0, -delta) }
}

/** Libellé automatique : « Caméra 2 · 18h59 · coup d'envoi à 30:02 » ou « Caméra 2 · 19h59 · suite (29:58 de jeu) » */
export function sliceLabel(slice: Slice, kickoff: string, timezone: string) {
  const { seek, matchAt } = sliceTiming(slice, kickoff)
  const base = `Caméra ${slice.camera} · ${hourLabel(slice.start, timezone)}`
  return seek > 0 ? `${base} · coup d’envoi à ${formatClock(seek)}` : `${base} · suite (${formatClock(matchAt)} de jeu)`
}

/** Tranches à récupérer pour un match : celles qui démarrent dans l'heure avant le coup d'envoi ou pendant le match */
export function sliceWindow(kickoff: string, durationMin: number, timezone: string) {
  const start = new Date(kickoff).getTime()
  return {
    from: hourLabel(new Date(start - 3600_000).toISOString(), timezone),
    to: hourLabel(new Date(start + durationMin * 60_000).toISOString(), timezone),
  }
}

/** Fin du nom de fichier d'une tranche, pour la retrouver dans le dossier : « Camera 2-20261209-185958 » */
export function sliceFileHint(slice: Slice, timezone: string) {
  const { day, time } = localParts(slice.start, timezone)
  const seconds = String(new Date(slice.start).getUTCSeconds()).padStart(2, '0')
  return `Camera ${slice.camera}-${day.replaceAll('-', '')}-${time.replace(':', '')}${seconds}`
}

/** Tranche décrite par une vidéo : d'après son lien, sinon d'après son nom */
export const videoSlice = (video: { url: string; label: string }, timezone: string) =>
  parseSlice(video.url, timezone) ?? parseSlice(video.label, timezone)

/** Vidéo collée par un admin : un lien, et le nom du fichier s'il est sur la même ligne */
export type PastedVideo = { url: string; name: string }

const HTTPS_LINK = /https:\/\/[^\s<>"]+/g
const VIDEO_EXTENSION = /\.(mp4|m4v|webm|mov)$/i

/**
 * Lit un collage de plusieurs vidéos, une par ligne :
 * - « https://youtu.be/… » seul (le nom sera lu sur YouTube) ;
 * - « Terrain 3 Camera 1-20261209-185958 https://youtu.be/… » (texte partagé depuis l'appli YouTube, par exemple) ;
 * - « Terrain 3 Camera 1-20261209-185958.mp4 » seul : rattaché au dossier de partage du club s'il est renseigné.
 * Les doublons sont ignorés.
 */
export function parsePastedVideos(text: string, fallbackUrl?: string | null): PastedVideo[] {
  const videos: PastedVideo[] = []
  const seen = new Set<string>()
  for (const line of text.split(/\r?\n/)) {
    const links = (line.match(HTTPS_LINK) ?? []).map((l) => l.replace(/[),.;:!?]+$/, '')).filter(isHttpsUrl)
    const name = line.replace(HTTPS_LINK, ' ').replace(/\s+/g, ' ').trim().replace(VIDEO_EXTENSION, '')
    const entries = links.length
      ? links.map((url) => ({ url, name: links.length === 1 ? name : '' }))
      : fallbackUrl && name && SLICE_NAME.test(name) ? [{ url: fallbackUrl, name }] : []
    for (const entry of entries) {
      const key = `${entry.url}|${entry.name}`
      if (seen.has(key)) continue
      seen.add(key)
      videos.push(entry)
    }
  }
  return videos
}
