// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/ui/Toast'
import type { useHistory } from '@/hooks/useHistory'
import { me, setApp } from '@/test/mockApp'
import type { MatchVideoRow } from '@/types/database.types'
import { MatchVideos } from './MatchVideos'

vi.mock('@/context/AppContext', () => import('@/test/mockApp'))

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

  it('l’admin ajoute une vidéo avec un libellé proposé', async () => {
    const api = renderVideos([], true)
    await user.click(screen.getByRole('button', { name: /Vidéos du match/ }))
    await user.type(screen.getByLabelText('Lien de la vidéo'), 'https://nas.example/t3.mp4')
    await user.click(screen.getByRole('button', { name: /Ajouter/ }))
    expect(api.addVideo).toHaveBeenCalledWith('m1', 'Terrain 3 · Caméra 1 · Partie 1', 'https://nas.example/t3.mp4', 0)
  })
})
