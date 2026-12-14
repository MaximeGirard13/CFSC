import { videoSource } from '@/domain/videos'

/**
 * Titre d'une vidéo YouTube (publique ou non répertoriée), via le service oEmbed de YouTube.
 * YouTube reprend le nom du fichier comme titre à l'envoi : on y retrouve donc la caméra et l'heure.
 * Renvoie null si la vidéo est privée, introuvable ou si YouTube ne répond pas.
 */
export async function youtubeTitle(url: string, signal?: AbortSignal): Promise<string | null> {
  if (videoSource(url).kind !== 'youtube') return null
  try {
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, { signal })
    if (!response.ok) return null
    const data: unknown = await response.json()
    const title = (data as { title?: unknown } | null)?.title
    return typeof title === 'string' && title.trim() ? title.trim() : null
  } catch {
    return null
  }
}
