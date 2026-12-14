import { ExternalLink, FolderOpen, Plus, Video, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/basics'
import { Input } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import {
  formatClock, isHttpsUrl, sliceFileHint, sliceLabel, sliceTiming, sliceWindow, suggestLabel, videoFolderName,
  videoSlice, videoSource, type Slice,
} from '@/domain/videos'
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

function AddVideoForm({ matchId, playedAt, count, api }: {
  matchId: string; playedAt: string; count: number; api: ReturnType<typeof useHistory>
}) {
  const { timezone, group } = useApp()
  const [label, setLabel] = useState('')
  // Par défaut, le lien du dossier de partage : il suffit alors de taper le nom du fichier
  const [url, setUrl] = useState(group.video_share_url ?? '')
  const { busy, run } = useAction()
  const valid = isHttpsUrl(url.trim())
  // Nom de fichier du complexe reconnu (dans le lien ou le nom) : libellé et calage automatiques
  const slice = videoSlice({ url: url.trim(), label }, timezone)
  const range = sliceWindow(playedAt, group.match_duration_min || 60, timezone)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!valid) return
    void run(async () => {
      const name = slice ? sliceFileHint(slice, timezone) : label.trim() || suggestLabel(count)
      await api.addVideo(matchId, name, url.trim(), count)
      setLabel('')
      setUrl(group.video_share_url ?? '')
    }, 'Vidéo ajoutée')
  }

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-xl bg-slate-800/60 p-3">
      <p className="text-xs font-semibold text-slate-300">Ajouter une vidéo (admin)</p>
      <p className="text-[11px] text-slate-400">
        Dans le dossier <strong className="font-mono">{videoFolderName(playedAt, timezone)}</strong>, prends pour chaque caméra
        les fichiers dont l’heure dans le nom est entre <strong>{range.from}</strong> et <strong>{range.to}</strong>{' '}
        (en général 2 par caméra).
      </p>
      <Input aria-label="Nom de la vidéo" placeholder="Nom du fichier, ex. Terrain 3 Camera 1-20261209-185958.mp4" maxLength={80}
        value={label} onChange={(e) => setLabel(e.target.value)} />
      <Input aria-label="Lien de la vidéo" type="url" inputMode="url" placeholder="https://…" required
        value={url} onChange={(e) => setUrl(e.target.value)} />
      {slice && (
        <p className="text-[11px] text-emerald-300">Reconnu : {sliceLabel(slice, playedAt, timezone)}</p>
      )}
      <Button type="submit" small disabled={busy || !valid}><Plus className="size-4" /> Ajouter</Button>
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
          {me.is_admin && <AddVideoForm matchId={matchId} playedAt={playedAt} count={videos.length} api={api} />}
          <p className="mt-2 text-[11px] text-slate-500">
            Réservé aux membres du groupe : ne partage pas ces vidéos en dehors (droit à l’image).
          </p>
        </div>
      )}
    </section>
  )
}
