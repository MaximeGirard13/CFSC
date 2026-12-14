// Calculs autour des séances Footbar d'un joueur : moyennes, records, écarts, séries pour les graphiques.
// Tout est pur (aucune requête) pour être testé facilement.
import type { FootbarSession } from '@/services/footbar'

export type MetricKey =
  | 'distance' | 'sprint_speed' | 'playing_time' | 'sprint_count' | 'hsr_plus'
  | 'acceleration_count' | 'deceleration_count' | 'footbar_load' | 'intensity'
  | 'pass_count' | 'shot_count' | 'shot_speed' | 'goals_scored' | 'assists_delivered'

export type Metric = {
  key: MetricKey
  label: string
  unit: string
  /** Valeur affichable (unités françaises) à partir de la séance, null si absente */
  value: (s: FootbarSession) => number | null
  /** Nombre de décimales à l'affichage */
  digits: number
}

const ms = (v: number | null) => (v === null ? null : v * 3.6)

/** Mètres parcourus par minute de jeu : l'intensité de la séance */
export function intensity(s: FootbarSession) {
  const time = s.playing_time ?? s.duration
  if (s.distance === null || !time) return null
  return s.distance / (time / 60)
}

export const METRICS: Record<MetricKey, Metric> = {
  distance: { key: 'distance', label: 'Distance', unit: 'km', digits: 2, value: (s) => (s.distance === null ? null : s.distance / 1000) },
  sprint_speed: { key: 'sprint_speed', label: 'Vitesse max', unit: 'km/h', digits: 1, value: (s) => ms(s.sprint_speed) },
  playing_time: { key: 'playing_time', label: 'Temps de jeu', unit: 'min', digits: 0, value: (s) => (s.playing_time === null ? null : s.playing_time / 60) },
  sprint_count: { key: 'sprint_count', label: 'Sprints', unit: '', digits: 0, value: (s) => s.sprint_count },
  hsr_plus: { key: 'hsr_plus', label: 'Course rapide', unit: 'm', digits: 0, value: (s) => s.hsr_plus },
  acceleration_count: { key: 'acceleration_count', label: 'Accélérations', unit: '', digits: 0, value: (s) => s.acceleration_count },
  deceleration_count: { key: 'deceleration_count', label: 'Décélérations', unit: '', digits: 0, value: (s) => s.deceleration_count },
  footbar_load: { key: 'footbar_load', label: 'Charge', unit: '', digits: 0, value: (s) => s.footbar_load },
  intensity: { key: 'intensity', label: 'Intensité', unit: 'm/min', digits: 0, value: intensity },
  pass_count: { key: 'pass_count', label: 'Passes', unit: '', digits: 0, value: (s) => s.pass_count },
  shot_count: { key: 'shot_count', label: 'Tirs', unit: '', digits: 0, value: (s) => s.shot_count },
  shot_speed: { key: 'shot_speed', label: 'Tir le plus fort', unit: 'km/h', digits: 1, value: (s) => ms(s.shot_speed) },
  goals_scored: { key: 'goals_scored', label: 'Buts', unit: '', digits: 0, value: (s) => s.goals_scored },
  assists_delivered: { key: 'assists_delivered', label: 'Passes décisives', unit: '', digits: 0, value: (s) => s.assists_delivered },
}

/** Indicateurs physiques comparés au record (barres d'intensité) */
export const PHYSICAL: MetricKey[] = [
  'distance', 'intensity', 'sprint_speed', 'sprint_count', 'hsr_plus', 'acceleration_count', 'deceleration_count', 'footbar_load',
]
/** Indicateurs ballon */
export const BALL: MetricKey[] = ['goals_scored', 'assists_delivered', 'pass_count', 'shot_count', 'shot_speed']
/** Indicateurs proposés dans le graphique de progression */
export const TRENDS: MetricKey[] = ['distance', 'intensity', 'sprint_speed', 'sprint_count', 'footbar_load']

export const formatMetric = (key: MetricKey, value: number) =>
  value.toLocaleString('fr-FR', { minimumFractionDigits: METRICS[key].digits, maximumFractionDigits: METRICS[key].digits })

export type Point = { id: number; date: string; value: number }

/** Série chronologique d'un indicateur (les séances sans valeur sont ignorées) */
export function series(sessions: FootbarSession[], key: MetricKey): Point[] {
  return sessions
    .map((s) => ({ id: s.id, date: s.start_date, value: METRICS[key].value(s) }))
    .filter((p): p is Point => p.value !== null)
    .sort((a, b) => a.date.localeCompare(b.date))
}

export type Summary = {
  /** Moyenne des autres séances (null s'il n'y en a pas) */
  average: number | null
  /** Meilleure valeur, toutes séances confondues (séance courante comprise) */
  best: Point | null
  /** Écart de la séance courante à la moyenne des autres, en % */
  delta: number | null
  /** La séance courante est le record (et il y avait au moins une autre séance) */
  isRecord: boolean
}

/** Situe la séance courante par rapport aux autres séances du joueur */
export function summarize(sessions: FootbarSession[], key: MetricKey, current?: FootbarSession | null): Summary {
  const points = series(sessions, key)
  const others = points.filter((p) => p.id !== current?.id)
  const average = others.length ? others.reduce((sum, p) => sum + p.value, 0) / others.length : null
  const best = points.reduce<Point | null>((top, p) => (!top || p.value > top.value ? p : top), null)
  const value = current ? METRICS[key].value(current) : null
  const delta = value !== null && average ? ((value - average) / average) * 100 : null
  const isRecord = value !== null && others.length > 0 && others.every((p) => value > p.value)
  return { average, best, delta, isRecord }
}
