import { describe, expect, it } from 'vitest'
import { isHttpsUrl, suggestLabel, videoFolderName, videoSource } from './videos'

describe('vidéos des matchs', () => {
  it('intègre YouTube sans cookie, quel que soit le format du lien', () => {
    const embed = { kind: 'youtube', embed: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ' }
    expect(videoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10')).toEqual(embed)
    expect(videoSource('https://youtu.be/dQw4w9WgXcQ')).toEqual(embed)
    expect(videoSource('https://m.youtube.com/live/dQw4w9WgXcQ')).toEqual(embed)
  })

  it('lit directement les fichiers vidéo et les téléchargements Synology', () => {
    expect(videoSource('https://nas.example/videos/terrain3.MP4')).toEqual({ kind: 'file' })
    expect(videoSource('https://x.quickconnect.to/fsdownload/abc/T3_cam1.mp4?x=1')).toEqual({ kind: 'file' })
    expect(videoSource('https://x.quickconnect.to/fsdownload/abc/T3_cam1')).toEqual({ kind: 'file' })
  })

  it('ouvre le reste (page de partage) dans un nouvel onglet', () => {
    expect(videoSource('https://gofile.fr4.quickconnect.to/sharing/PYf4gHf88')).toEqual({ kind: 'link' })
    expect(videoSource('pas un lien')).toEqual({ kind: 'link' })
  })

  it('donne le dossier du jour, à l’heure de Paris', () => {
    expect(videoFolderName('2026-12-09T18:30:00Z', 'Europe/Paris')).toBe('09_12_2026')
    expect(videoFolderName('2026-12-31T23:30:00Z', 'Europe/Paris')).toBe('01_01_2027')
  })

  it('n’accepte que les liens https', () => {
    expect(isHttpsUrl('https://nas.example/v.mp4')).toBe(true)
    expect(isHttpsUrl('http://nas.example/v.mp4')).toBe(false)
    expect(isHttpsUrl('javascript:alert(1)')).toBe(false)
  })

  it('propose terrain 3, deux caméras, en deux parties', () => {
    expect([0, 1, 2, 3].map(suggestLabel)).toEqual([
      'Terrain 3 · Caméra 1 · Partie 1', 'Terrain 3 · Caméra 2 · Partie 1',
      'Terrain 3 · Caméra 1 · Partie 2', 'Terrain 3 · Caméra 2 · Partie 2',
    ])
  })
})
