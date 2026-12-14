import { ChevronDown, Clock, ExternalLink, FolderOpen, Play, Plus, Trash2, Video } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { inputClass } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import {
  formatClock, parsePastedVideos, planYouTubeVideos, sliceFileHint, sliceLabel, sliceTiming,
  suggestLabel, videoFolderName, videoSlice, videoSource, youtubeWatchUrl, type Slice, type VideoSource,
  type YouTubeVideo,
} from '@/domain/videos'
import { youtubeTitle } from '@/lib/youtubeTitle'
import type { useHistory } from '@/hooks/useHistory'
import type { MatchVideoRow } from '@/types/database.types'

const external = { target: '_blank', rel: 'noopener noreferrer' } as const

/** Vignette YouTube masquée si elle ne charge pas (hors ligne, bloqueur) */
const hideOnError = (event: { currentTarget: HTMLImageElement }) => { event.currentTarget.style.visibility = 'hidden' }

type Shown = MatchVideoRow & { title: string; slice: Slice | null; seek: number; source: VideoSource; href: string }

/** Vidéo prête à afficher : source, titre, départ au coup d'envoi, lien d'ouverture */
function describe(video: MatchVideoRow, playedAt: string, timezone: string): Shown {
  const source = videoSource(video.url)
  const slice = source.kind === 'youtube' ? null : videoSlice(video, timezone)
  const seek = source.kind === 'youtube' ? source.start : slice ? sliceTiming(slice, playedAt).seek : 0
  return {
    ...video, source, slice, seek,
    title: slice ? sliceLabel(slice, playedAt, timezone) : video.label,
    href: source.kind === 'youtube' ? source.watch : video.url,
  }
}

/** Badge « coup d'envoi à 30:02 » */
const KickoffBadge = ({ seek }: { seek: number }) => (seek > 0 ? (
  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-slate-100">
    <Clock className="size-3" aria-hidden /> coup d’envoi à {formatClock(seek)}
  </span>
) : null)

/** Lecteur YouTube : vignette d'abord, le lecteur (sans cookie) ne se charge qu'au clic */
function YouTubePlayer({ video, source }: { video: Shown; source: YouTubeVideo }) {
  const [playing, setPlaying] = useState(false)
  if (playing) {
    return (
      <iframe src={`${source.embed}&autoplay=1`} title={video.title} allowFullScreen
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin"
        className="aspect-video w-full rounded-xl bg-black" />
    )
  }
  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label={`Lire ${video.title}`}
      className="group relative block aspect-video w-full overflow-hidden rounded-xl bg-black">
      <img src={source.thumbnail} alt="" loading="lazy" onError={hideOnError} className="size-full object-cover opacity-80 transition group-hover:opacity-100" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" />
      <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-emerald-500 text-slate-950 shadow-lg transition group-hover:scale-110">
        <Play className="ml-1 size-7 fill-current" aria-hidden />
      </span>
      <span className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2 text-left">
        <span className="text-sm font-bold text-white drop-shadow">{video.title}</span>
        <KickoffBadge seek={video.seek} />
      </span>
    </button>
  )
}

/** Lecteur adapté au lien : YouTube intégré, fichier vidéo (calé sur le coup d'envoi), ou bouton vers le serveur */
function Player({ video }: { video: Shown }) {
  const { timezone } = useApp()
  const { source } = video
  if (source.kind === 'youtube') return <YouTubePlayer key={video.id} video={video} source={source} />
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

/** Vignette de la liste : image YouTube ou pictogramme */
function Thumb({ video, selected, onSelect }: { video: Shown; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={selected} onClick={onSelect}
      className={`overflow-hidden rounded-lg bg-slate-800 text-left ring-2 transition ${
        selected ? 'ring-emerald-400' : 'ring-transparent hover:ring-slate-600'
      }`}>
      <span className="relative block aspect-video bg-slate-950">
        {video.source.kind === 'youtube'
          ? <img src={video.source.thumbnail} alt="" loading="lazy" onError={hideOnError} className="size-full object-cover" />
          : <Video className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 text-slate-500" aria-hidden />}
        {selected && <span className="absolute inset-0 bg-emerald-500/15" />}
      </span>
      <span className="block truncate px-1.5 py-1 text-[10px] font-semibold">{video.title}</span>
    </button>
  )
}

const Help = ({ children }: { children: ReactNode }) => <p className="text-[11px] leading-snug text-slate-400">{children}</p>

/**
 * Ajout groupé : l'admin colle plusieurs liens YouTube (un par ligne). YouTube garde le nom du fichier comme titre :
 * on le lit, et chaque vidéo est rangée toute seule (caméra, partie, départ au coup d'envoi).
 */
function PasteYouTubeForm({ matchId, playedAt, existing, api }: {
  matchId: string; playedAt: string; existing: Shown[]; api: ReturnType<typeof useHistory>
}) {
  const { timezone } = useApp()
  const [text, setText] = useState('')
  const [titles, setTitles] = useState<Record<string, string | null>>({})
  const { busy, run } = useAction()

  const known = new Set(existing.flatMap((v) => (v.source.kind === 'youtube' ? [v.source.id] : [])))
  const seen = new Set<string>()
  const pasted = parsePastedVideos(text).flatMap((v) => {
    const source = videoSource(v.url)
    if (source.kind !== 'youtube' || known.has(source.id) || seen.has(source.id)) return []
    seen.add(source.id)
    return [{ ...v, id: source.id, start: source.start }]
  })
  const items = pasted.map((v) => {
    const title = v.name || titles[v.url] || null
    return { ...v, title, slice: title ? videoSlice({ url: '', label: title }, timezone) : null }
  })
  const recognized = items.flatMap((v) => (v.slice ? [{ id: v.id, slice: v.slice }] : []))
  const plan = planYouTubeVideos(recognized, playedAt, existing.map((v) => v.label))
  const planned = new Map(plan.map((p) => [p.id, p]))
  const missingKey = pasted.filter((v) => !v.name && !(v.url in titles)).map((v) => v.url).join(' ')
  const loading = missingKey !== ''

  // Lit le titre des vidéos collées sur YouTube (une fois par lien, 8 s au plus)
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
    const giveUp = setTimeout(() => urls.forEach((url) => done(url, null)), 8000)
    return () => { clearTimeout(timer); clearTimeout(giveUp); controller.abort() }
  }, [missingKey])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!items.length || loading) return
    void run(async () => {
      let position = existing.length
      for (const p of plan) await api.addVideo(matchId, p.label, p.url, position++)
      for (const v of items.filter((i) => !i.slice)) {
        await api.addVideo(matchId, v.title || suggestLabel(position), youtubeWatchUrl(v.id, v.start), position)
        position += 1
      }
      setText('')
    }, items.length > 1 ? `${items.length} vidéos ajoutées` : 'Vidéo ajoutée')
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl bg-slate-800/60 p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold text-slate-200"><Plus className="size-4" /> Ajouter des vidéos YouTube</p>
      <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Liens YouTube"
        placeholder={'Un lien par ligne, ex. https://youtu.be/…\nou : nom du fichier + lien'} className={`${inputClass} py-2 text-sm`} />
      {items.length > 0 && (
        <ul className="space-y-1 text-[11px]" aria-label="Vidéos reconnues">
          {items.map((v) => {
            const p = planned.get(v.id)
            return (
              <li key={v.id} className={p ? 'text-emerald-300' : 'text-amber-300'}>
                {p
                  ? `Reconnu : ${p.label}${p.seek > 0 ? ` · coup d’envoi à ${formatClock(p.seek)}` : ''}`
                  : v.title
                    ? `« ${v.title} » : caméra et heure non reconnues, ajoutée sous ce nom`
                    : !(v.url in titles)
                      ? 'Lecture du titre sur YouTube…'
                      : 'Titre introuvable : ajoute le nom du fichier sur la même ligne que le lien'}
              </li>
            )
          })}
        </ul>
      )}
      <Button type="submit" small disabled={busy || loading || !items.length}>
        <Plus className="size-4" /> {items.length > 1 ? `Ajouter ${items.length} vidéos` : 'Ajouter la vidéo collée'}
      </Button>
      <Help>
        Mets les vidéos sur YouTube en « non répertorié » et garde le nom du fichier comme titre (réglage par défaut) :
        caméra, partie et moment du coup d’envoi sont trouvés tout seuls. Lien de partage ou de YouTube Studio, les deux marchent.
      </Help>
      <Help>
        Si le titre est introuvable, ajoute le nom du fichier sur la même ligne que le lien, ex.{' '}
        <span className="font-mono">Terrain 3 Camera 1-20261209-185958 https://youtu.be/…</span>
      </Help>
    </form>
  )
}

/** Vidéos d'un match archivé : une par caméra et par partie */
export function MatchVideos({ matchId, playedAt, api }: {
  matchId: string; playedAt: string; api: ReturnType<typeof useHistory>
}) {
  const { me, group, timezone } = useApp()
  const videos = api.videos.filter((v) => v.match_id === matchId)
    .map((v) => describe(v, playedAt, timezone))
    .sort((a, b) => a.slice && b.slice
      ? a.slice.camera - b.slice.camera || a.slice.start.localeCompare(b.slice.start)
      : a.title.localeCompare(b.title, 'fr', { numeric: true }) || a.position - b.position)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const { busy, run } = useAction()
  const [confirm, confirmDialog] = useConfirm()
  const folder = group.video_share_url
  if (!videos.length && !me.is_admin && !folder) return null

  const selected = videos.find((v) => v.id === selectedId) ?? videos[0]
  const remove = async (video: Shown) => {
    if (!(await confirm({
      title: 'Supprimer la vidéo ?',
      message: <>« {video.title} » ne sera plus affichée pour ce match. La vidéo elle-même reste sur YouTube.</>,
      confirmLabel: 'Supprimer',
    }))) return
    void run(() => api.removeVideo(video.id), 'Vidéo supprimée')
  }

  return (
    <section className="mt-3 overflow-hidden rounded-xl border border-slate-800">
      <button type="button" aria-expanded={open} aria-controls={`videos-${matchId}`} onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 p-3 text-left text-sm font-bold hover:bg-slate-800/50">
        <span aria-hidden className="grid size-7 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
          <Play className="ml-0.5 size-3.5 fill-current" />
        </span>
        Vidéos du match
        <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
          {videos.length ? `${videos.length} vidéo${videos.length > 1 ? 's' : ''}` : 'aucune'}
        </span>
        <ChevronDown aria-hidden
          className={`size-5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={`videos-${matchId}`} className="space-y-3 px-3 pb-3">
          {selected && (
            <div>
              <Player video={selected} />
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate font-semibold">{selected.title}</span>
                <a href={selected.href} {...external} className="inline-flex shrink-0 items-center gap-1 text-cyan-300 hover:underline">
                  <ExternalLink className="size-3.5" aria-hidden />
                  {selected.source.kind === 'youtube' ? 'Ouvrir dans YouTube' : 'Ouvrir / télécharger'}
                </a>
                {me.is_admin && (
                  <button type="button" disabled={busy} onClick={() => remove(selected)}
                    aria-label={`Supprimer ${selected.title}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-semibold text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/10 disabled:opacity-50">
                    <Trash2 className="size-3.5" aria-hidden /> Supprimer
                  </button>
                )}
              </div>
            </div>
          )}
          {videos.length > 1 && (
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4" role="tablist" aria-label="Vidéos">
              {videos.map((v) => (
                <Thumb key={v.id} video={v} selected={v.id === selected?.id} onSelect={() => setSelectedId(v.id)} />
              ))}
            </div>
          )}
          {!videos.length && <p className="text-xs text-slate-400">Aucune vidéo rattachée à ce match.</p>}
          {folder && (
            <a href={folder} {...external}
              className="flex items-center gap-2 rounded-xl bg-slate-800 p-2.5 text-xs hover:bg-slate-700">
              <FolderOpen className="size-4 shrink-0 text-emerald-400" aria-hidden />
              <span>
                Sur le serveur du complexe, ouvre le dossier{' '}
                <strong className="font-mono text-slate-100">{videoFolderName(playedAt, timezone)}</strong>
              </span>
            </a>
          )}
          {me.is_admin && <PasteYouTubeForm matchId={matchId} playedAt={playedAt} existing={videos} api={api} />}
          <p className="text-[11px] text-slate-500">
            Réservé aux membres du groupe : ne partage pas ces vidéos en dehors (droit à l’image).
          </p>
        </div>
      )}
      {confirmDialog}
    </section>
  )
}
