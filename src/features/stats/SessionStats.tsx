import type { FootbarSession } from '@/services/footbar'

const kmh = (ms: number | null) => (ms === null ? null : (ms * 3.6).toFixed(1))
const km = (m: number | null) => (m === null ? null : (m / 1000).toFixed(2))
const minutes = (s: number | null) => (s === null ? null : Math.round(s / 60))

/** Chiffres clés d'une séance Footbar (les valeurs absentes ne sont pas affichées) */
export function SessionStats({ session }: { session: FootbarSession }) {
  const tiles: [string, string | number | null, string][] = [
    ['Distance', km(session.distance), 'km'],
    ['Vitesse max', kmh(session.sprint_speed), 'km/h'],
    ['Durée', minutes(session.duration), 'min'],
    ['Temps de jeu', minutes(session.playing_time), 'min'],
    ['Sprints', session.sprint_count, ''],
    ['Course rapide', session.hsr_plus === null ? null : Math.round(session.hsr_plus), 'm'],
    ['Accélérations', session.acceleration_count, ''],
    ['Décélérations', session.deceleration_count, ''],
    ['Charge', session.footbar_load === null ? null : Math.round(session.footbar_load), ''],
    ['Passes', session.pass_count, ''],
    ['Tirs', session.shot_count, ''],
    ['Tir le plus fort', kmh(session.shot_speed), 'km/h'],
    ['Buts', session.goals_scored, ''],
    ['Passes décisives', session.assists_delivered, ''],
    ['Effort ressenti', session.rpe, '/ 10'],
  ]

  return (
    <dl className="grid grid-cols-3 gap-2">
      {tiles.filter(([, value]) => value !== null).map(([label, value, unit]) => (
        <div key={label} className="rounded-xl bg-slate-800 p-2 text-center">
          <dd className="text-lg font-black">
            {value}
            {unit && <span className="ml-0.5 text-[11px] font-medium text-slate-400">{unit}</span>}
          </dd>
          <dt className="text-[11px] leading-tight text-slate-400">{label}</dt>
        </div>
      ))}
    </dl>
  )
}
