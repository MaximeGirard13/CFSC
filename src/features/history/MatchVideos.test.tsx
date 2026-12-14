// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import type { useHistory } from '@/hooks/useHistory'
import { me, setApp } from '@/test/mockApp'
import type { MatchVideoRow } from '@/types/database.types'
import { MatchVideos } from './MatchVideos'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))
const titles: Record<string, string | null> = {}
vi.mock('@/lib/youtubeTitle', () => ({ youtubeTitle: vi.fn(async (url: string) => titles[url] ?? null) }))

const user = userEvent.setup()
const video = (id: string, label: string, url: string): MatchVideoRow =>
  ({ id, match_id: 'm1', label, url, position: 0, created_at: '2026-12-10T00:00:00Z' })

function renderVideos(videos: MatchVideoRow[], isAdmin = false) {
  setApp({ me: me({ is_admin: isAdmin }) })
  const api = { videos, addVideo: vi.fn(async () => {}), removeVideo: vi.fn(async () => {}) }
  render(<ToastProvider><MatchVideos matchId="m1" playedAt="2026-12-09T18:30:00Z" api={api as unknown as ReturnType<typeof useHistory>} /></ToastProvider>)
  return api
}

afterEach(() => cleanup())

describe('Vidéos du match', () => {
  it('rien pour un membre quand il n’y a pas de vidéo', () => {
    renderVideos([])
    expect(screen.queryByText('Vidéos du match')).toBeNull()
  })

  it('indique le dossier du jour quand le dossier du club est renseigné', async () => {
    setApp({ group: { video_share_url: 'https://nas.example/sharing/abc' } as never })
    render(<ToastProvider><MatchVideos matchId="m1" playedAt="2026-12-09T18:30:00Z"
      api={{ videos: [] } as unknown as ReturnType<typeof useHistory>} /></ToastProvider>)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    expect(screen.getByText('09_12_2026').closest('a')?.getAttribute('href')).toBe('https://nas.example/sharing/abc')
  })

  it('lit le fichier sélectionné et passe d’une caméra à l’autre', async () => {
    renderVideos([
      video('a', 'Caméra 1', 'https://nas.example/cam1.mp4'),
      video('b', 'Caméra 2', 'https://youtu.be/dQw4w9WgXcQ'),
    ])
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    expect(document.querySelector('video')?.getAttribute('src')).toBe('https://nas.example/cam1.mp4')
    await user.click(screen.getByRole('tab', { name: 'Caméra 2' }))
    expect(screen.getByTitle('Caméra 2').getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
  })

  it('un lien de partage s’ouvre dans un nouvel onglet', async () => {
    renderVideos([video('a', 'Terrain 3', 'https://x.quickconnect.to/sharing/abc')])
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    const link = screen.getByRole('link', { name: /Ouvrir Terrain 3/ })
    expect(link.getAttribute('target')).toBe('_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })

  it('reconnaît les tranches du complexe : libellé, ordre et calage sur le coup d’envoi', async () => {
    const file = 'https://nas.example/fsdownload/k/Terrain%203%20Camera%201-20261209-191942.mp4'
    renderVideos([
      video('a', 'Camera 1-20261209-201943', 'https://nas.example/sharing/abc'),
      video('b', 'x', file),
    ])
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Caméra 1 · 19h19 · coup d’envoi à 10:18', 'Caméra 1 · 20h19 · suite (49:43 de jeu)',
    ])
    // Kick-off 19h30 : 10 min 18 s après le début du fichier de 19h19m42
    expect(document.querySelector('video')?.getAttribute('src')).toBe(`${file}#t=618`)
    await user.click(screen.getByRole('tab', { name: /20h19/ }))
    expect(screen.getByText('…Camera 1-20261209-201943.mp4')).toBeTruthy()
  })

  it('l’admin n’a qu’à taper le nom du fichier quand le dossier du club est renseigné', async () => {
    setApp({ me: me({ is_admin: true }), group: { video_share_url: 'https://nas.example/sharing/abc', match_duration_min: 60 } as never })
    const api = { videos: [], addVideo: vi.fn(async () => {}), removeVideo: vi.fn(async () => {}) }
    render(<ToastProvider><MatchVideos matchId="m1" playedAt="2026-12-09T18:30:00Z"
      api={api as unknown as ReturnType<typeof useHistory>} /></ToastProvider>)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.type(screen.getByLabelText('Liens des vidéos'), 'Terrain 3 Camera 2-20261209-185958.mp4')
    expect(screen.getByText(/Reconnu : Caméra 2 · 18h59 · coup d’envoi à 30:02/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Ajouter/ }))
    expect(api.addVideo).toHaveBeenCalledWith('m1', 'Camera 2-20261209-185958', 'https://nas.example/sharing/abc', 0)
  })

  it('l’admin ajoute une vidéo avec un libellé proposé', async () => {
    const api = renderVideos([], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.type(screen.getByLabelText('Liens des vidéos'), 'https://nas.example/t3.mp4')
    await user.click(screen.getByRole('button', { name: /Ajouter/ }))
    expect(api.addVideo).toHaveBeenCalledWith('m1', 'Terrain 3 · Caméra 1 · Partie 1', 'https://nas.example/t3.mp4', 0)
  })

  it('colle plusieurs liens YouTube : nom lu sur YouTube, rangés par caméra et par heure', async () => {
    Object.assign(titles, {
      'https://youtu.be/aaaaaaaaaaa': 'Terrain 3 Camera 2-20261209-195958',
      'https://youtu.be/bbbbbbbbbbb': 'Terrain 3 Camera 1-20261209-191942',
      'https://youtu.be/ccccccccccc': 'Terrain 3 Camera 2-20261209-185958',
    })
    const api = renderVideos([video('x', 'Camera 2-20261209-185958', 'https://youtu.be/ccccccccccc')], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    const pasted = 'https://youtu.be/aaaaaaaaaaa\nhttps://youtu.be/bbbbbbbbbbb\nhttps://youtu.be/ccccccccccc'
    await user.click(screen.getByLabelText('Liens des vidéos'))
    await user.paste(pasted)
    // la 3e est déjà rattachée au match : ignorée
    const button = await screen.findByRole('button', { name: 'Ajouter 2 vidéos' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false), { timeout: 2000 })
    expect(screen.getByText(/Reconnu : Caméra 1 · 19h19/)).toBeTruthy()
    await user.click(button)
    expect(api.addVideo.mock.calls).toEqual([
      ['m1', 'Camera 1-20261209-191942', 'https://youtu.be/bbbbbbbbbbb', 1],
      ['m1', 'Camera 2-20261209-195958', 'https://youtu.be/aaaaaaaaaaa', 2],
    ])
  })

  it('demande le nom du fichier quand YouTube ne le donne pas', async () => {
    renderVideos([], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.click(screen.getByLabelText('Liens des vidéos'))
    await user.paste('https://youtu.be/zzzzzzzzzzz')
    expect(await screen.findByText(/Nom introuvable/, undefined, { timeout: 2000 })).toBeTruthy()
  })
})
