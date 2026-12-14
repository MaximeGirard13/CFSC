import { ExternalLink, FolderOpen, Plus, Video, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { inputClass } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import {
  formatClock, parsePastedVideos, sliceFileHint, sliceLabel, sliceTiming, sliceWindow, suggestLabel, videoFolderName,
  videoSlice, videoSource, type PastedVideo, type Slice,
} from '@/domain/videos'
import { youtubeTitle } from '@/lib/youtubeTitle'
import type { useHistory } from '@/hooks/useHistory'
import type { MatchVideoRow } from '@/types/database.types'

const external = { target: '_blank', rel: 'noopener noreferrer' } as const

type Shown = MatchVideoRow & { title: string; slice: Slice | null; seek: number }

/** Lecteur adapté au lien : YouTube intégré, fichier vidéo (calé sur le coup d'envoi), ou bouton vers le serveur */
function Player({ video }: { video: Shown }) {
  const { timezone } = useApp()
  const source = videoSource(video.url)
  if (source.kind === 'youtube') {
    return (
      <iframe src={source.embed} title={video.title} loading="lazy" allowFullScreen
        allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin"
        className="aspect-video w-full rounded-xl bg-black" />
    )
  }
  if (source.kind === 'file') {
    return (
      <video key={video.id} src={video.seek > 0 && !video.url.includes('#') ? `${video.url}#t=${Math.floor(video.seek)}` : video.url}
        controls playsInline preload="metadata"
        className="aspect-video w-full rounded-xl bg-black">
        <a href={video.url} {...external}>Ouvrir la vidéo</a>
      </video>
    )
  }
  return (
    <a href={video.url} {...external}
      className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl bg-slate-950 text-center text-sm text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800">
      <Video className="size-8 text-emerald-400" aria-hidden />
      <span className="font-semibold">Ouvrir {video.title}</span>
      {video.slice && (
        <span className="px-6 text-xs text-slate-300">
          Fichier <strong className="font-mono">…{sliceFileHint(video.slice, timezone)}.mp4</strong>
          {video.seek > 0 && <> : avance à <strong>{formatClock(video.seek)}</strong> pour le coup d’envoi</>}
        </span>
      )}
      <span className="px-6 text-xs text-slate-500">La vidéo s’ouvre sur le serveur du complexe, dans un nouvel onglet.</span>
    </a>
  )
}

type Pending = PastedVideo & { title: string | null; slice: Slice | null }

/**
 * Ajout de vidéos par l'admin : il colle un ou plusieurs liens (un par ligne). Pour un lien YouTube, le nom est lu
 * sur YouTube (qui reprend le nom du fichier), d'où la caméra et l'heure : la vidéo se range toute seule.
 */
function AddVideoForm({ matchId, playedAt, existing, api }: {
  matchId: string; playedAt: string; existing: MatchVideoRow[]; api: ReturnType<typeof useHistory>
}) {
  const { timezone, group } = useApp()
  const [text, setText] = useState('')
  const [titles, setTitles] = useState<Record<string, string | null>>({})
  const { busy, run } = useAction()
  const range = sliceWindow(playedAt, group.match_duration_min || 60, timezone)

  const pasted = parsePastedVideos(text, group.video_share_url)
  const known = new Set(existing.map((v) => `${v.url}|${v.label}`))
  const items: Pending[] = pasted.map((v) => {
    const title = v.name || titles[v.url] || null
    return { ...v, title, slice: videoSlice({ url: v.url, label: title ?? '' }, timezone) }
  }).filter((v) => !known.has(`${v.url}|${v.slice ? sliceFileHint(v.slice, timezone) : v.title ?? ''}`))
  const missing = pasted.filter((v) => !v.name && !(v.url in titles) && videoSource(v.url).kind === 'youtube')
  const loading = missing.length > 0

  // Lit le nom des vidéos YouTube collées (une seule fois par lien)
  const missingKey = missing.map((v) => v.url).join(' ')
  useEffect(() => {
    if (!missingKey) return
    const urls = missingKey.split(' ')
    const controller = new AbortController()
    const done = (url: string, title: string | null) => setTitles((t) => (url in t ? t : { ...t, [url]: title }))
    const timer = setTimeout(() => {
      for (const url of urls) {
        void youtubeTitle(url, controller.signal).then((title) => {
          if (!controller.signal.aborted) done(url, title)
        })
      }
    }, 300)
    // YouTube trop lent : on n'attend pas plus de 8 s, l'admin pourra taper le nom lui-même
    const giveUp = setTimeout(() => urls.forEach((url) => done(url, null)), 8000)
    return () => { clearTimeout(timer); clearTimeout(giveUp); controller.abort() }
  }, [missingKey])

  const sorted = [...items].sort((a, b) => a.slice && b.slice
    ? a.slice.camera - b.slice.camera || a.slice.start.localeCompare(b.slice.start)
    : 0)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!sorted.length || loading) return
    void run(async () => {
      let position = existing.length
      for (const v of sorted) {
        const label = v.slice ? sliceFileHint(v.slice, timezone) : v.title || suggestLabel(position)
        await api.addVideo(matchId, label, v.url, position)
        position += 1
      }
      setText('')
    }, sorted.length > 1 ? `${sorted.length} vidéos ajoutées` : 'Vidéo ajoutée')
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-xl bg-slate-800/60 p-3">
      <p className="text-xs font-semibold text-slate-300">Ajouter des vidéos (admin)</p>
      <p className="text-[11px] text-slate-400">
        Dans le dossier <strong className="font-mono">{videoFolderName(playedAt, timezone)}</strong>, prends pour chaque caméra
        les fichiers dont l’heure dans le nom est entre <strong>{range.from}</strong> et <strong>{range.to}</strong>{' '}
        (en général 2 par caméra). Mets-les sur YouTube en « non répertorié » sans changer leur titre, puis colle les liens ici.
      </p>
      <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Liens des vidéos"
        placeholder={'Un lien par ligne, ex. https://youtu.be/…\nou le nom du fichier suivi du lien'}
        className={`${inputClass} py-2 text-sm`} />
      {items.length > 0 && (
        <ul className="space-y-1 text-[11px]" aria-label="Vidéos reconnues">
          {sorted.map((v) => (
            <li key={`${v.url}|${v.name}`} className={v.slice ? 'text-emerald-300' : 'text-amber-300'}>
              {v.slice
                ? `Reconnu : ${sliceLabel(v.slice, playedAt, timezone)}`
                : v.title
                  ? `« ${v.title} » : caméra et heure non reconnues, la vidéo sera ajoutée sous ce nom`
                  : videoSource(v.url).kind === 'youtube' && !(v.url in titles)
                    ? 'Lecture du nom sur YouTube…'
                    : 'Nom introuvable : ajoute le nom du fichier sur la même ligne que le lien'}
            </li>
          ))}
        </ul>
      )}
      {pasted.length > 0 && !items.length && <p className="text-[11px] text-slate-400">Ces vidéos sont déjà ajoutées.</p>}
      <Button type="submit" small disabled={busy || loading || !items.length}>
        <Plus className="size-4" /> {items.length > 1 ? `Ajouter ${items.length} vidéos` : 'Ajouter'}
      </Button>
      <p className="text-[11px] text-slate-500">
        Lien YouTube (non répertorié) ou fichier .mp4 direct : lecture dans l’appli. Lien de partage du serveur :
        bouton qui l’ouvre.
      </p>
    </form>
  )
}

/** Vidéos d'un match archivé : une par caméra et par partie */
export function MatchVideos({ matchId, playedAt, api }: {
  matchId: string; playedAt: string; api: ReturnType<typeof useHistory>
}) {
  const { me, group, timezone } = useApp()
  const videos: Shown[] = api.videos.filter((v) => v.match_id === matchId).map((v) => {
    const slice = videoSlice(v, timezone)
    return {
      ...v, slice,
      title: slice ? sliceLabel(slice, playedAt, timezone) : v.label,
      seek: slice ? sliceTiming(slice, playedAt).seek : 0,
    }
  }).sort((a, b) => a.slice && b.slice
    ? a.slice.camera - b.slice.camera || a.slice.start.localeCompare(b.slice.start)
    : a.position - b.position)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const { busy, run } = useAction()
  const folder = group.video_share_url
  if (!videos.length && !me.is_admin && !folder) return null

  const selected = videos.find((v) => v.id === selectedId) ?? videos[0]
  const remove = (video: Shown) => {
    if (!window.confirm(`Retirer « ${video.title} » ? (la vidéo reste sur le serveur)`)) return
    void run(() => api.removeVideo(video.id), 'Vidéo retirée')
  }

  return (
    <section className="mt-3 rounded-xl border border-slate-800">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 p-3 text-left text-sm font-bold">
        <Video className="size-4 text-emerald-400" aria-hidden />
        Vidéos du match
        <span className="ml-auto text-xs font-semibold text-slate-400">
          {videos.length ? `${videos.length} vidéo${videos.length > 1 ? 's' : ''}` : 'aucune'}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3">
          {selected && (
            <>
              {videos.length > 1 && (
                <div className="mb-2 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Vidéos">
                  {videos.map((v) => (
                    <button key={v.id} type="button" role="tab" aria-selected={v.id === selected.id}
                      onClick={() => setSelectedId(v.id)}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                        v.id === selected.id ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}>
                      {v.title}
                    </button>
                  ))}
                </div>
              )}
              <Player video={selected} />
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate font-semibold">{selected.title}</span>
                <a href={selected.url} {...external} className="inline-flex items-center gap-1 text-cyan-300 hover:underline">
                  <ExternalLink className="size-3.5" aria-hidden /> Ouvrir / télécharger
                </a>
                {me.is_admin && (
                  <button type="button" disabled={busy} onClick={() => remove(selected)}
                    aria-label={`Retirer ${selected.title}`} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300">
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </>
          )}
          {!videos.length && <p className="text-xs text-slate-400">Aucune vidéo rattachée à ce match.</p>}
          {folder && (
            <a href={folder} target="_blank" rel="noopener noreferrer"
              className="mt-2 flex items-center gap-2 rounded-xl bg-slate-800 p-2.5 text-xs hover:bg-slate-700">
              <FolderOpen className="size-4 shrink-0 text-emerald-400" aria-hidden />
              <span>
                Sur le serveur du complexe, ouvre le dossier{' '}
                <strong className="font-mono text-slate-100">{videoFolderName(playedAt, timezone)}</strong>
              </span>
            </a>
          )}
          {me.is_admin && <AddVideoForm matchId={matchId} playedAt={playedAt} existing={videos} api={api} />}
          <p className="mt-2 text-[11px] text-slate-500">
            Réservé aux membres du groupe : ne partage pas ces vidéos en dehors (droit à l’image).
          </p>
        </div>
      )}
    </section>
  )
}
