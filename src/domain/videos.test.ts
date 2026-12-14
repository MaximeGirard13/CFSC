import { describe, expect, it } from 'vitest'
import {
  formatClock, isHttpsUrl, parsePastedVideos, parseSlice, planYouTubeVideos, parseTimestamp, youtubeWatchUrl, sliceFileHint, sliceLabel, sliceTiming, sliceWindow, suggestLabel,
  videoFolderName, videoSource,
} from './videos'

describe('vidéos des matchs', () => {
  it('intègre YouTube sans cookie, quel que soit le format du lien (YouTube Studio compris)', () => {
    for (const link of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&feature=share',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://m.youtube.com/live/dQw4w9WgXcQ',
      'https://studio.youtube.com/video/dQw4w9WgXcQ/edit',
    ]) {
      expect(videoSource(link)).toEqual({
        kind: 'youtube', id: 'dQw4w9WgXcQ', start: 0,
        embed: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&playsinline=1',
        watch: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      })
    }
  })

  it('démarre au coup d’envoi indiqué dans le lien', () => {
    const video = videoSource('https://youtu.be/dQw4w9WgXcQ?t=1802')
    expect(video).toMatchObject({ start: 1802, watch: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1802' })
    expect(video.kind === 'youtube' && video.embed).toContain('start=1802')
    expect(['1802', '30m02s', '30:02', '0:30:02'].map(parseTimestamp)).toEqual([1802, 1802, 1802, 1802])
    expect(parseTimestamp('1h2m5s')).toBe(3725)
    expect(parseTimestamp('n’importe quoi')).toBe(0)
    expect(youtubeWatchUrl('abcdefghijk', 90.6)).toBe('https://www.youtube.com/watch?v=abcdefghijk&t=90')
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

  describe('tranches d’une heure des caméras du complexe', () => {
    const TZ = 'Europe/Paris'
    const kickoff = '2026-12-09T18:30:00Z' // 19h30 à Paris
    const first = parseSlice('Terrain 3 Camera 2-20261209-185958.mp4', TZ)!
    const second = parseSlice('https://nas/fsdownload/x/Terrain%203%20Camera%202-20261209-195959.mp4', TZ)!

    it('lit la caméra et l’heure de début, même dans un lien encodé', () => {
      expect(first).toEqual({ camera: 2, start: '2026-12-09T17:59:58.000Z' })
      expect(second).toEqual({ camera: 2, start: '2026-12-09T18:59:59.000Z' })
      expect(parseSlice('https://youtu.be/abc', TZ)).toBeNull()
    })

    it('cale la lecture sur le coup d’envoi', () => {
      expect(sliceTiming(first, kickoff)).toEqual({ seek: 1802, matchAt: 0 })
      expect(sliceTiming(second, kickoff)).toEqual({ seek: 0, matchAt: 1799 })
      expect(formatClock(1802)).toBe('30:02')
      expect(formatClock(3725)).toBe('1:02:05')
    })

    it('nomme les tranches et retrouve le nom du fichier', () => {
      expect(sliceLabel(first, kickoff, TZ)).toBe('Caméra 2 · 18h59 · coup d’envoi à 30:02')
      expect(sliceLabel(second, kickoff, TZ)).toBe('Caméra 2 · 19h59 · suite (29:59 de jeu)')
      expect(sliceFileHint(first, TZ)).toBe('Camera 2-20261209-185958')
      expect(parseSlice(sliceFileHint(first, TZ), TZ)).toEqual(first)
    })

    it('donne la plage horaire des fichiers à prendre', () => {
      expect(sliceWindow(kickoff, 60, TZ)).toEqual({ from: '18h30', to: '20h30' })
    })
  })
})

describe('collage de plusieurs vidéos', () => {
  it('un lien par ligne, avec le nom du fichier éventuel, sans doublon', () => {
    expect(parsePastedVideos([
      'https://youtu.be/aaaaaaaaaaa',
      'Terrain 3 Camera 1-20261209-185958.mp4 https://youtu.be/bbbbbbbbbbb.',
      '',
      'https://youtu.be/aaaaaaaaaaa',
    ].join('\n'))).toEqual([
      { url: 'https://youtu.be/aaaaaaaaaaa', name: '' },
      { url: 'https://youtu.be/bbbbbbbbbbb', name: 'Terrain 3 Camera 1-20261209-185958' },
    ])
  })

  it('un nom de fichier seul pointe vers le dossier du club, s’il est renseigné', () => {
    const line = 'Terrain 3 Camera 2-20261209-185958.mp4'
    expect(parsePastedVideos(line, 'https://nas.example/sharing/abc'))
      .toEqual([{ url: 'https://nas.example/sharing/abc', name: 'Terrain 3 Camera 2-20261209-185958' }])
    expect(parsePastedVideos(line)).toEqual([])
  })

  it('range les vidéos YouTube par caméra et par heure, calées sur le coup d’envoi', () => {
    const tz = 'Europe/Paris'
    const slice = (name: string) => parseSlice(name, tz)!
    expect(planYouTubeVideos([
      { id: 'cam2b', slice: slice('Camera 2-20261209-195958') },
      { id: 'cam1a', slice: slice('Camera 1-20261209-191942') },
      { id: 'cam2a', slice: slice('Camera 2-20261209-185958') },
    ], '2026-12-09T18:30:00Z', ['Caméra 1 · Partie 1'])).toEqual([
      { id: 'cam1a', label: 'Caméra 1 · Partie 2', url: 'https://www.youtube.com/watch?v=cam1a&t=618', seek: 618 },
      { id: 'cam2a', label: 'Caméra 2 · Partie 1', url: 'https://www.youtube.com/watch?v=cam2a&t=1802', seek: 1802 },
      { id: 'cam2b', label: 'Caméra 2 · Partie 2', url: 'https://www.youtube.com/watch?v=cam2b', seek: 0 },
    ])
  })
})
