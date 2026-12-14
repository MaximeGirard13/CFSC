import { useId } from 'react'

/**
 * Couleurs du maillot du club (Classico Social Club) : corps vert turquoise, col et poignets
 * anthracite, motif moucheté noir sur les épaules et les manches. La version noire en est le négatif.
 */
const palettes = {
  turquoise: {
    body: '#46d1ae', shade: '#24a585', tonal: '#7ce6cb', trim: '#33383d',
    edge: '#1f8a70', speckle: '#15191c', crest: '#15191c', crestLine: '#f1ead9', text: '#08261f',
  },
  noire: {
    body: '#2a2f35', shade: '#0d1013', tonal: '#454c54', trim: '#46d1ae',
    edge: '#6b7480', speckle: '#46d1ae', crest: '#0d1013', crestLine: '#46d1ae', text: '#f8fafc',
  },
} as const

export type JerseyTone = keyof typeof palettes

/** Silhouette : col rond, manches courtes, coupe droite */
const SHIRT = 'M37 8 L43 5 Q50 14 57 5 L63 8 L88 21 L95 39 L80 45 L76 36 L76 94 L24 94 L24 36 L20 45 L5 39 L12 21 Z'

/** Éclats anguleux des épaules et des manches (gauche puis droite, en miroir) */
const SHARDS = [
  'M12 21 L30 12 L24 24 L19 22 L14 36 L9 33 Z',
  'M30 15 L37 10 L33 22 L27 25 Z',
  'M18 30 L26 26 L23 38 L16 40 Z',
]
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${100 - Number(x)} ${y}`)

/** Maillot du club aux couleurs d'une équipe, avec un numéro ou un score au centre */
export function Jersey({ tone, label, className = 'size-16', dimmed = false, title }: {
  tone: JerseyTone; label?: string | number; className?: string; dimmed?: boolean; title?: string
}) {
  const c = palettes[tone]
  const id = useId().replace(/:/g, '')
  const text = label === undefined ? '' : String(label)
  const shards = [...SHARDS, ...SHARDS.map(mirror)]
  return (
    <svg viewBox="0 0 100 100" className={`${className} shrink-0 transition ${dimmed ? 'opacity-45 saturate-50' : ''}`}
      data-tone={tone} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.body} />
          <stop offset="1" stopColor={c.shade} />
        </linearGradient>
        {/* Mouchetis : petits tirets serrés, comme l'imprimé du maillot */}
        <pattern id={`${id}-speckle`} width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect x="0.2" y="0.3" width="1.4" height="0.8" rx="0.3" fill={c.speckle} />
          <rect x="1.5" y="1.5" width="1" height="0.8" rx="0.3" fill={c.speckle} />
          <rect x="0.4" y="1.9" width="0.6" height="0.5" rx="0.2" fill={c.speckle} />
        </pattern>
        <clipPath id={`${id}-clip`}><path d={SHIRT} /></clipPath>
      </defs>

      <path d={SHIRT} fill={`url(#${id}-fill)`} />
      <g clipPath={`url(#${id}-clip)`}>
        {/* Rayures ton sur ton en zigzag sur le torse */}
        <path d="M24 50 L50 34 L44 52 L76 40 L76 47 L52 60 L58 44 L24 62 Z M24 74 L46 62 L41 78 L76 64 L76 70 L50 84 L54 70 L24 86 Z"
          fill={c.tonal} opacity="0.22" />
        {/* Éclats mouchetés sur les épaules et les manches */}
        <g fill={`url(#${id}-speckle)`}>
          {shards.map((d) => <path key={d} d={d} />)}
        </g>
        <g fill={c.speckle} opacity="0.85">
          <path d="M14 27 L22 23 L17 31 Z" />
          <path d="M86 27 L78 23 L83 31 Z" />
          <path d="M80 15 L84 17 L78 25 Z" />
        </g>
        {/* Poignets et coins du bas anthracite */}
        <g stroke={c.trim} strokeWidth="5" fill="none">
          <path d="M3 36 L21 42.5" />
          <path d="M97 36 L79 42.5" />
        </g>
        <path d="M24 88 L30 94 L24 94 Z M76 88 L70 94 L76 94 Z" fill={c.trim} />
      </g>

      {/* Col rond anthracite avec petite fente */}
      <g clipPath={`url(#${id}-clip)`} stroke={c.trim} fill="none">
        <path d="M43 5 Q50 14 57 5" strokeWidth="7" />
        <path d="M50 12 L50 19" strokeWidth="1.3" strokeLinecap="round" />
      </g>
      <path d={SHIRT} fill="none" stroke={c.edge} strokeWidth="1.2" strokeLinejoin="round" />

      {/* Écusson Classico Social Club sur la poitrine */}
      <g transform="translate(64 28)">
        <circle r="6.5" fill={c.crest} />
        <circle r="5.1" fill="none" stroke={c.crestLine} strokeWidth="0.6" />
        <circle r="2.6" fill="#f8fafc" />
        <path d="M0 -1.2 L1.14 -0.37 L0.71 0.97 L-0.71 0.97 L-1.14 -0.37 Z M0 -1.2 L0 -2.6 M1.14 -0.37 L2.5 -0.8 M0.71 0.97 L1.5 2.1 M-0.71 0.97 L-1.5 2.1 M-1.14 -0.37 L-2.5 -0.8"
          fill="#15191c" stroke="#15191c" strokeWidth="0.45" />
        <path d="M-3.2 3.9 L3.2 3.9" stroke={c.crestLine} strokeWidth="0.9" />
      </g>
      {/* Patch de manche */}
      <path d="M13 28 L19 26 L20 31 Q18 34.5 15.5 35 Q13 33.5 12.5 30 Z" fill={c.crest} stroke={c.crestLine} strokeWidth="0.5"
        transform="rotate(-8 16 30)" />

      {text && (
        <text x="50" y="64" textAnchor="middle" dominantBaseline="middle" fill={c.text}
          fontSize={text.length > 2 ? 22 : 30} fontWeight="900" fontFamily="system-ui, sans-serif">
          {text}
        </text>
      )}
    </svg>
  )
}
