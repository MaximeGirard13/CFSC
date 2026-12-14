import { useId } from 'react'

const palettes = {
  turquoise: { body: '#22d3ee', shade: '#0891b2', trim: '#0e7490', text: '#083344' },
  noire: { body: '#1e293b', shade: '#020617', trim: '#94a3b8', text: '#f8fafc' },
} as const

export type JerseyTone = keyof typeof palettes

const SHIRT = 'M30 12 L40 7 Q50 17 60 7 L70 12 L93 30 L83 45 L74 39 L74 93 L26 93 L26 39 L17 45 L7 30 Z'

/** Maillot dessiné aux couleurs d'une équipe, avec un numéro ou un score au centre */
export function Jersey({ tone, label, className = 'size-16', dimmed = false, title }: {
  tone: JerseyTone; label?: string | number; className?: string; dimmed?: boolean; title?: string
}) {
  const c = palettes[tone]
  const id = useId()
  const text = label === undefined ? '' : String(label)
  return (
    <svg viewBox="0 0 100 100" className={`${className} shrink-0 transition ${dimmed ? 'opacity-45 saturate-50' : ''}`}
      role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.body} />
          <stop offset="1" stopColor={c.shade} />
        </linearGradient>
        <clipPath id={`${id}-clip`}><path d={SHIRT} /></clipPath>
      </defs>
      <path d={SHIRT} fill={`url(#${id}-fill)`} stroke={c.trim} strokeWidth="2.5" strokeLinejoin="round" />
      <g clipPath={`url(#${id}-clip)`} fill="none" stroke={c.trim} strokeWidth="3">
        {/* Col en V et bandes de manches */}
        <path d="M40 7 Q50 22 60 7" />
        <path d="M85 26 L76 40" />
        <path d="M15 26 L24 40" />
      </g>
      {text && (
        <text x="50" y="64" textAnchor="middle" dominantBaseline="middle" fill={c.text}
          fontSize={text.length > 2 ? 22 : 30} fontWeight="900" fontFamily="system-ui, sans-serif">
          {text}
        </text>
      )}
    </svg>
  )
}
