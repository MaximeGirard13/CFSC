// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import type { useHistory } from '@/hooks/useHistory'
import { me, setApp } from '@/test/mockApp'
import type { MatchVideoRow } from '@/types/database.types'
import '@/test/dialog'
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
    // Vignette d'abord : rien n'est chargé depuis YouTube avant le clic
    expect(screen.queryByTitle('Caméra 2')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Lire Caméra 2' }))
    expect(screen.getByTitle('Caméra 2').getAttribute('src')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1&autoplay=1')
    expect(screen.getByRole('link', { name: /Ouvrir dans YouTube/ }).getAttribute('href'))
      .toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  })

  it('le chevron replie et déplie les vidéos', async () => {
    renderVideos([video('a', 'Caméra 1', 'https://nas.example/cam1.mp4')])
    const toggle = screen.getByRole('button', { name: /Vidéos du match/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('video')).toBeNull()
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(toggle.querySelector('svg.rotate-180')).not.toBeNull()
    expect(document.querySelector('video')).not.toBeNull()
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelector('video')).toBeNull()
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

  it('colle plusieurs liens YouTube : titre lu sur YouTube, caméra, partie et coup d’envoi trouvés', async () => {
    Object.assign(titles, {
      'https://youtu.be/aaaaaaaaaaa': 'Terrain 3 Camera 2-20261209-195958',
      'https://youtu.be/bbbbbbbbbbb': 'Terrain 3 Camera 1-20261209-191942',
    })
    const api = renderVideos([video('x', 'Caméra 2 · Partie 1', 'https://youtu.be/ccccccccccc')], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.click(screen.getByLabelText('Liens YouTube'))
    // la 3e est déjà rattachée au match : ignorée
    await user.paste('https://youtu.be/aaaaaaaaaaa\nhttps://youtu.be/bbbbbbbbbbb\nhttps://youtu.be/ccccccccccc')
    const button = screen.getByRole('button', { name: 'Ajouter 2 vidéos' })
    await waitFor(() => expect(button.hasAttribute('disabled')).toBe(false), { timeout: 2000 })
    expect(screen.getByText('Reconnu : Caméra 1 · Partie 1 · coup d’envoi à 10:18')).toBeTruthy()
    await user.click(button)
    expect(api.addVideo.mock.calls).toEqual([
      ['m1', 'Caméra 1 · Partie 1', 'https://www.youtube.com/watch?v=bbbbbbbbbbb&t=618', 1],
      ['m1', 'Caméra 2 · Partie 2', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 2],
    ])
  })

  it('demande le nom du fichier quand YouTube ne donne pas le titre', async () => {
    renderVideos([], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.click(screen.getByLabelText('Liens YouTube'))
    await user.paste('https://youtu.be/zzzzzzzzzzz')
    expect(await screen.findByText(/Titre introuvable/, undefined, { timeout: 2000 })).toBeTruthy()
  })

  it('un lien YouTube Studio sans nom de fichier garde son départ et un nom proposé', async () => {
    const api = renderVideos([], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.click(screen.getByLabelText('Liens YouTube'))
    await user.paste('Mon match https://studio.youtube.com/video/dQw4w9WgXcQ/edit')
    await user.click(screen.getByRole('button', { name: 'Ajouter la vidéo collée' }))
    expect(api.addVideo).toHaveBeenCalledWith('m1', 'Mon match', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 0)
  })

  it('un seul moyen d’ajout : plus de formulaire vidéo par vidéo', async () => {
    renderVideos([], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    expect(screen.queryByLabelText('Lien de la vidéo')).toBeNull()
    expect(screen.queryByLabelText('Nom de la vidéo')).toBeNull()
  })

  it('l’admin supprime une vidéo après confirmation ; un membre ne voit pas le bouton', async () => {
    const api = renderVideos([video('a', 'Caméra 1 · Partie 1', 'https://youtu.be/aaaaaaaaaaa')], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    const button = screen.getByRole('button', { name: 'Supprimer Caméra 1 · Partie 1' })
    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(api.removeVideo).not.toHaveBeenCalled()
    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(api.removeVideo).toHaveBeenCalledWith('a')
    cleanup()
    renderVideos([video('a', 'Caméra 1 · Partie 1', 'https://youtu.be/aaaaaaaaaaa')])
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    expect(screen.queryByRole('button', { name: /Supprimer/ })).toBeNull()
  })
})

