import type { ButtonHTMLAttributes, ReactNode } from 'react'

const variants = {
  primary: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400',
  secondary: 'bg-slate-800 text-slate-100 hover:bg-slate-700',
  ghost: 'text-slate-300 hover:bg-slate-800',
  danger: 'bg-rose-600 text-white hover:bg-rose-500',
  whatsapp: 'bg-green-600 text-white hover:bg-green-500',
}
export type Variant = keyof typeof variants

export const buttonClass = (variant: Variant = 'primary', small = false) =>
  `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
    small ? 'min-h-9 px-3 text-xs' : 'min-h-11 px-4 text-sm'
  } ${variants[variant]}`

export function Button({
  variant, small, className = '', ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  return <button type="button" {...props} className={`${buttonClass(variant, small)} ${className}`} />
}

export function Card({ title, subtitle, action, children, className = '' }: {
  title?: ReactNode; subtitle?: ReactNode; action?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section className={`rounded-2xl border border-slate-800 bg-slate-900 p-4 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">{title}</h2>
            {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

const tones = {
  emerald: 'bg-emerald-500/15 text-emerald-300',
  cyan: 'bg-cyan-500/15 text-cyan-300',
  amber: 'bg-amber-500/15 text-amber-300',
  sky: 'bg-sky-500/15 text-sky-300',
  rose: 'bg-rose-500/15 text-rose-300',
  slate: 'bg-slate-700/60 text-slate-300',
}
export type Tone = keyof typeof tones

export function Badge({ tone = 'slate', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${tones[tone]}`}>
      {children}
    </span>
  )
}

const avatarSizes = { sm: 'size-9 text-sm', lg: 'size-20 text-2xl' } as const

/** Petite couronne dorée posée en haut à droite de la photo du président */
function Crown({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 18" role="img" aria-label="Président"
      className={`pointer-events-none absolute rotate-[20deg] drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)] ${className}`}>
      <title>Président</title>
      <path d="M2 6.5 6.5 11 12 2.5 17.5 11 22 6.5 20 15.5H4Z" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" strokeLinejoin="round" />
      <rect x="4" y="15" width="16" height="2.5" rx="0.8" fill="#f59e0b" stroke="#92400e" strokeWidth="1" />
      <circle cx="12" cy="2.5" r="1.6" fill="#fde68a" stroke="#92400e" strokeWidth="0.8" />
      <circle cx="2" cy="6.5" r="1.4" fill="#fde68a" stroke="#92400e" strokeWidth="0.8" />
      <circle cx="22" cy="6.5" r="1.4" fill="#fde68a" stroke="#92400e" strokeWidth="0.8" />
    </svg>
  )
}

/** Taille de la couronne selon le diamètre de la photo (classe size-N) */
const crownFor = (size: string) =>
  size.includes('size-20') ? 'size-9 -right-2 -top-4'
    : size.includes('size-9') ? 'size-5 -right-1.5 -top-2.5'
      : 'size-3.5 -right-1 -top-2'

/** Habille une photo d'une couronne si c'est celle du président */
function WithCrown({ president, size, children }: { president?: boolean; size: string; children: ReactNode }) {
  if (!president) return <>{children}</>
  return (
    <span className="relative inline-flex shrink-0">
      {children}
      <Crown className={crownFor(size)} />
    </span>
  )
}

export function Avatar({ name, src, size = 'sm', president }: {
  name: string; src?: string; size?: keyof typeof avatarSizes; president?: boolean
}) {
  const box = `${avatarSizes[size]} shrink-0 rounded-full`
  return (
    <WithCrown president={president} size={avatarSizes[size]}>
      {src
        ? <img src={src} alt="" className={`${box} object-cover`} />
        : (
          <span aria-hidden className={`${box} grid place-items-center bg-slate-800 font-bold text-cyan-300`}>
            {name.slice(0, 2).toUpperCase()}
          </span>
        )}
    </WithCrown>
  )
}

/** Mini photo à côté d'un nom : n'affiche rien si le joueur n'en a pas ajouté */
export function Photo({ src, className = 'size-6', president }: { src?: string; className?: string; president?: boolean }) {
  if (!src) return null
  return (
    <WithCrown president={president} size={className}>
      <img src={src} alt="" className={`${className} shrink-0 rounded-full object-cover`} />
    </WithCrown>
  )
}

export const EmptyState =({ children }: { children: ReactNode }) => (
  <p className="rounded-2xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
    {children}
  </p>
)

export const Spinner = ({ label = 'Chargement…' }: { label?: string }) => (
  <div role="status" className="flex flex-col items-center gap-3 p-8 text-sm text-slate-400">
    <span className="size-8 animate-spin rounded-full border-4 border-slate-700 border-t-emerald-400" />
    {label}
  </div>
)
