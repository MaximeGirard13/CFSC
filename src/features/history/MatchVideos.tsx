import { Clock, ExternalLink, FolderOpen, Play, Plus, Video, X } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/basics'
import { useConfirm } from '@/components/ui/ConfirmDialog'
import { Input, inputClass } from '@/components/ui/forms'
import { useAction } from '@/components/ui/Toast'
import { useApp } from '@/context/AppContext'
import {
  cameraLabel, formatClock, isHttpsUrl, parsePastedVideos, parseTimestamp, planYouTubeVideos, sliceFileHint, sliceLabel, sliceTiming, sliceWindow,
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
          : <Video className="absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 text-slate-500" aria-hidden />}
        {selected && <span className="absolute inset-0 bg-emerald-500/15" />}
      </span>
      <span className="block truncate px-2 py-1.5 text-[11px] font-semibold">{video.title}</span>
    </button>
  )
}

/** Choix 1 / 2 en boutons */
function Segmented({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5">
      <span className="w-16 text-[11px] text-slate-400">{label}</span>
      {[1, 2].map((n) => (
        <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}
          className={`size-8 rounded-lg text-xs font-bold ${value === n ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-700'}`}>
          {n}
        </button>
      ))}
    </div>
  )
}

const Help = ({ children }: { children: ReactNode }) => <p className="text-[11px] leading-snug text-slate-400">{children}</p>

/** Caméra et partie proposées pour la n-ième vidéo : C1 P1, C2 P1, C1 P2, C2 P2 */
const nextSlot = (count: number) => ({ camera: (count % 2) + 1, part: (Math.floor(count / 2) % 2) + 1 })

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
    return [{ ...v, id: source.id }]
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
        await api.addVideo(matchId, v.title || suggestLabel(position), youtubeWatchUrl(v.id), position)
        position += 1
      }
      setText('')
    }, items.length > 1 ? `${items.length} vidéos ajoutées` : 'Vidéo ajoutée')
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl bg-slate-800/60 p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold text-slate-200"><Plus className="size-4" /> Coller plusieurs liens YouTube</p>
      <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Liens YouTube"
        placeholder={'Un lien par ligne, ex. https://youtu.be/…'} className={`${inputClass} py-2 text-sm`} />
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
        Garde le nom du fichier comme titre sur YouTube (c’est le réglage par défaut) : caméra, partie et coup d’envoi
        sont alors trouvés tout seuls.
      </Help>
    </form>
  )
}

function AddVideoForm({ matchId, playedAt, count, api }: {
  matchId: string; playedAt: string; count: number; api: ReturnType<typeof useHistory>
}) {
  const { timezone, group } = useApp()
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const [camera, setCamera] = useState(nextSlot(count).camera)
  const [part, setPart] = useState(nextSlot(count).part)
  const [kickoff, setKickoff] = useState('')
  const { busy, run } = useAction()

  const link = url.trim()
  const source = link ? videoSource(link) : null
  const youtube = source?.kind === 'youtube' ? source : null
  // Fichier du serveur du complexe reconnu (dans le lien ou le nom) : libellé et calage automatiques
  const slice = youtube ? null : videoSlice({ url: link, label }, timezone)
  // Sans lien, un nom de fichier reconnu renvoie au dossier de partage du groupe
  const target = link || (slice && group.video_share_url) || ''
  const valid = isHttpsUrl(target)
  const range = sliceWindow(playedAt, group.match_duration_min || 60, timezone)

  const reset = () => {
    setUrl('')
    setLabel('')
    setKickoff('')
    setCamera(nextSlot(count + 1).camera)
    setPart(nextSlot(count + 1).part)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!valid) return
    void run(async () => {
      if (youtube) {
        const start = parseTimestamp(kickoff) || youtube.start
        await api.addVideo(matchId, cameraLabel(camera, part), youtubeWatchUrl(youtube.id, start), count)
      } else {
        const name = slice ? sliceFileHint(slice, timezone) : label.trim() || suggestLabel(count)
        await api.addVideo(matchId, name, target, count)
      }
      reset()
    }, 'Vidéo ajoutée')
  }

  return (
    <form onSubmit={submit} className="space-y-2.5 rounded-xl bg-slate-800/60 p-3">
      <p className="flex items-center gap-1.5 text-xs font-bold text-slate-200"><Plus className="size-4" /> Ajouter une vidéo</p>
      <Input aria-label="Lien de la vidéo" type="url" inputMode="url" placeholder="Lien YouTube, ex. https://youtu.be/…"
        value={url} onChange={(e) => setUrl(e.target.value)} />

      {youtube ? (
        <div className="flex items-start gap-3">
          <span className="aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-slate-950">
            <img src={youtube.thumbnail} alt="" onError={hideOnError} className="size-full object-cover" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <Segmented label="Caméra" value={camera} onChange={setCamera} />
            <Segmented label="Partie" value={part} onChange={setPart} />
            <label className="flex items-center gap-1.5">
              <span className="w-16 text-[11px] leading-tight text-slate-400">Coup d’envoi à</span>
              <span className="w-[4.5rem]">
                <Input aria-label="Coup d’envoi dans la vidéo" placeholder={youtube.start ? formatClock(youtube.start) : 'mm:ss'}
                  className="!px-2 text-xs" value={kickoff} onChange={(e) => setKickoff(e.target.value)} />
              </span>
            </label>
          </div>
        </div>
      ) : (
        <>
          <Input aria-label="Nom de la vidéo" placeholder="ou nom du fichier du complexe, ex. Terrain 3 Camera 1-20261209-185958.mp4"
            maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
          {slice && <p className="text-[11px] text-emerald-300">Reconnu : {sliceLabel(slice, playedAt, timezone)}</p>}
        </>
      )}

      <Button type="submit" small disabled={busy || !valid}><Plus className="size-4" /> Ajouter</Button>
      <Help>
        <strong>YouTube</strong> (vidéo « non répertoriée ») : colle le lien de partage ou celui de YouTube Studio, choisis la
        caméra et la partie et, si besoin, le moment du coup d’envoi.
      </Help>
      {!youtube && (
        <Help>
          <strong>Serveur du complexe</strong> : dossier <strong className="font-mono">{videoFolderName(playedAt, timezone)}</strong>,
          fichiers dont l’heure est entre <strong>{range.from}</strong> et <strong>{range.to}</strong> ; tape juste le nom du fichier.
        </Help>
      )}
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
      title: 'Retirer la vidéo ?',
      message: <>« {video.title} » ne sera plus affichée pour ce match. La vidéo elle-même reste sur YouTube ou sur le serveur.</>,
      confirmLabel: 'Retirer',
    }))) return
    void run(() => api.removeVideo(video.id), 'Vidéo retirée')
  }

  return (
    <section className="mt-3 overflow-hidden rounded-xl border border-slate-800">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 p-3 text-left text-sm font-bold hover:bg-slate-800/50">
        <span aria-hidden className="grid size-7 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
          <Play className="ml-0.5 size-3.5 fill-current" />
        </span>
        Vidéos du match
        <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
          {videos.length ? `${videos.length} vidéo${videos.length > 1 ? 's' : ''}` : 'aucune'}
        </span>
      </button>
      {open && (
        <div className="space-y-3 px-3 pb-3">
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
                    aria-label={`Retirer ${selected.title}`} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300">
                    <X className="size-4" />
                  </button>
                )}
              </div>
            </div>
          )}
          {videos.length > 1 && (
            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Vidéos">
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
          {me.is_admin && <AddVideoForm matchId={matchId} playedAt={playedAt} count={videos.length} api={api} />}
          <p className="text-[11px] text-slate-500">
            Réservé aux membres du groupe : ne partage pas ces vidéos en dehors (droit à l’image).
          </p>
        </div>
      )}
      {confirmDialog}
    </section>
  )
}
