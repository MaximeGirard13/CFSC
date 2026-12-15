import { createElement } from 'react'
import { Jersey, type JerseyTone } from '@/components/ui/Jersey'
import { whatsappUrl } from '@/domain/whatsapp'

/** Image de compo à partager (format portrait 4:5, bien affiché par WhatsApp) */
export const IMAGE_WIDTH = 1080
export const IMAGE_HEIGHT = 1350

export type CompositionImageData = {
  groupName: string
  title: string
  when: string
  where: string
  teams: { tone: JerseyTone; label: string; players: string[] }[]
}

export type CompositionImageAssets = {
  logo: CanvasImageSource | null
  jerseys: Partial<Record<JerseyTone, CanvasImageSource>>
}

/** Sous-ensemble du contexte 2D utilisé pour dessiner (permet de le tester sans vrai canvas) */
export type DrawContext = Pick<CanvasRenderingContext2D,
  'fillStyle' | 'strokeStyle' | 'lineWidth' | 'font' | 'textAlign' | 'textBaseline'
  | 'fillRect' | 'fillText' | 'measureText' | 'drawImage' | 'beginPath' | 'closePath' | 'moveTo' | 'lineTo'
  | 'arc' | 'arcTo' | 'fill' | 'stroke' | 'clip' | 'save' | 'restore'>

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const MARGIN = 62

const TEAM_STYLES: Record<JerseyTone, { fill: string; border: string; label: string }> = {
  turquoise: { fill: 'rgba(6, 182, 212, 0.10)', border: 'rgba(34, 211, 238, 0.35)', label: '#67e8f9' },
  noire: { fill: 'rgba(0, 0, 0, 0.55)', border: '#334155', label: '#e2e8f0' },
}

/** Coupe le texte avec « … » pour qu'il tienne dans `maxWidth` (police déjà réglée) */
export function fitText(ctx: Pick<DrawContext, 'measureText'>, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let end = text.length
  while (end > 1 && ctx.measureText(`${text.slice(0, end).trimEnd()}…`).width > maxWidth) end--
  return `${text.slice(0, end).trimEnd()}…`
}

function roundedRect(ctx: DrawContext, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function text(ctx: DrawContext, value: string, x: number, y: number, style: {
  size: number; weight?: number; color: string; align?: CanvasTextAlign; maxWidth?: number
}) {
  ctx.font = `${style.weight ?? 400} ${style.size}px ${FONT}`
  ctx.fillStyle = style.color
  ctx.textAlign = style.align ?? 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(style.maxWidth ? fitText(ctx, value, style.maxWidth) : value, x, y)
}

/** Dessine la carte de la compo : logo, titre, date, lieu, puis une colonne par équipe avec son maillot */
export function drawComposition(ctx: DrawContext, data: CompositionImageData, assets: CompositionImageAssets) {
  ctx.fillStyle = '#020617'
  ctx.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT)

  // Logo rond du groupe, ou ses initiales
  const [lx, ly, lr] = [MARGIN + 73, 140, 75]
  ctx.save()
  ctx.beginPath()
  ctx.arc(lx, ly, lr, 0, Math.PI * 2)
  ctx.closePath()
  if (assets.logo) {
    ctx.clip()
    ctx.drawImage(assets.logo, lx - lr, ly - lr, lr * 2, lr * 2)
  } else {
    ctx.fillStyle = '#1e293b'
    ctx.fill()
  }
  ctx.restore()
  if (!assets.logo) text(ctx, data.groupName.slice(0, 2).toUpperCase(), lx, ly, { size: 56, weight: 900, color: '#67e8f9', align: 'center' })

  const textX = 242
  const textWidth = IMAGE_WIDTH - MARGIN - textX
  text(ctx, data.groupName.toUpperCase(), textX, 100, { size: 30, weight: 700, color: '#34d399', maxWidth: textWidth })
  text(ctx, data.title, textX, 162, { size: 62, weight: 900, color: '#f1f5f9', maxWidth: textWidth })

  const metaWidth = IMAGE_WIDTH - MARGIN * 2
  text(ctx, `📅 ${data.when}`, MARGIN, 277, { size: 34, color: '#cbd5e1', maxWidth: metaWidth })
  text(ctx, `📍 ${data.where}`, MARGIN, 331, { size: 34, color: '#cbd5e1', maxWidth: metaWidth })

  const gap = 32
  const cardTop = 405
  const cardHeight = 815
  const cardWidth = (IMAGE_WIDTH - MARGIN * 2 - gap) / 2
  data.teams.forEach((team, i) => {
    const style = TEAM_STYLES[team.tone]
    const x = MARGIN + i * (cardWidth + gap)
    const center = x + cardWidth / 2

    roundedRect(ctx, x, cardTop, cardWidth, cardHeight, 36)
    ctx.fillStyle = style.fill
    ctx.fill()
    ctx.strokeStyle = style.border
    ctx.lineWidth = 3
    ctx.stroke()

    const jersey = assets.jerseys[team.tone]
    if (jersey) ctx.drawImage(jersey, center - 125, cardTop + 35, 250, 250)
    text(ctx, team.label, center, cardTop + 332, { size: 50, weight: 900, color: style.label, align: 'center', maxWidth: cardWidth - 40 })

    const rowHeight = 75
    team.players.forEach((name, row) => {
      const top = cardTop + 385 + row * rowHeight
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x + 32, top)
      ctx.lineTo(x + cardWidth - 32, top)
      ctx.stroke()
      text(ctx, String(row + 1), x + 70, top + rowHeight / 2, { size: 28, color: '#94a3b8', align: 'right' })
      text(ctx, name, x + 86, top + rowHeight / 2, { size: 38, weight: 600, color: '#f1f5f9', maxWidth: cardWidth - 86 - 32 })
    })
  })

  text(ctx, 'Compo proposée dans l’appli', IMAGE_WIDTH / 2, 1271, { size: 26, color: '#64748b', align: 'center' })
}

/**
 * Le maillot de l'appli, en SVG autonome (dessinable dans un canvas).
 * Rendu en texte avec `react-dom/server` (chargé à la demande) : pas de second arbre React,
 * donc utilisable depuis un effet sans conflit avec le rendu en cours.
 */
export async function jerseySvg(tone: JerseyTone, size = 250) {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const markup = renderToStaticMarkup(createElement(Jersey, { tone, className: '' }))
  return markup.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"`)
}

function loadImage(src: string, crossOrigin?: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    if (crossOrigin) img.crossOrigin = crossOrigin
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`Image illisible : ${src}`))
    img.src = src
  })
}

async function loadJersey(tone: JerseyTone) {
  const url = URL.createObjectURL(new Blob([await jerseySvg(tone)], { type: 'image/svg+xml' }))
  try {
    return await loadImage(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function render(data: CompositionImageData, assets: CompositionImageAssets) {
  const canvas = document.createElement('canvas')
  canvas.width = IMAGE_WIDTH
  canvas.height = IMAGE_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas indisponible')
  drawComposition(ctx, data, assets)
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Image vide'))), 'image/png')
    } catch (e) {
      reject(e) // canvas « sali » par un logo servi sans CORS
    }
  })
}

/** Fabrique l'image PNG de la compo, entièrement dans le navigateur (rien n'est envoyé à un service externe) */
export async function buildCompositionImage(data: CompositionImageData, logoUrl: string | null) {
  const [logo, ...jerseys] = await Promise.all([
    logoUrl ? loadImage(logoUrl, 'anonymous').catch(() => null) : Promise.resolve(null),
    ...data.teams.map((t) => loadJersey(t.tone)),
  ])
  const assets: CompositionImageAssets = {
    logo,
    jerseys: Object.fromEntries(data.teams.map((t, i) => [t.tone, jerseys[i]])),
  }
  const blob = await render(data, assets).catch(() => render(data, { ...assets, logo: null }))
  return new File([blob], 'compo.png', { type: 'image/png' })
}

export type ShareNavigator = Pick<Navigator, 'share' | 'canShare'>

/** Vrai si le téléphone sait partager ce fichier (menu de partage → WhatsApp) */
export const canShareFile = (file: File, nav: Partial<ShareNavigator> = navigator) =>
  typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] })

function openWhatsApp(text: string) {
  const url = whatsappUrl(text)
  if (!window.open(url, '_blank', 'noopener')) window.location.href = url
}

/**
 * Partage l'image via le menu du téléphone (avec `caption` comme texte, s'il y en a une) ; si ce n'est pas
 * possible, ouvre WhatsApp avec le message texte.
 * Une annulation dans le menu de partage ne déclenche rien d'autre ; un refus renvoie 'error' (après le repli).
 */
export async function shareCompositionImage(file: File | null, fallbackText: string, {
  nav = navigator as Partial<ShareNavigator>, fallback = openWhatsApp, caption,
}: { nav?: Partial<ShareNavigator>; fallback?: (text: string) => void; caption?: string } = {}) {
  if (file && canShareFile(file, nav)) {
    try {
      await nav.share!(caption ? { files: [file], text: caption } : { files: [file] })
      return 'shared' as const
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return 'cancelled' as const
      console.error('Partage de l’image refusé', e)
      fallback(fallbackText)
      return 'error' as const
    }
  }
  fallback(fallbackText)
  return 'text' as const
}
