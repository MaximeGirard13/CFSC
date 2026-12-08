// Estimation du trafic en soirée autour de Toulouse (heuristique, pas une donnée temps réel)
import { isoWeekday, localParts } from './weeks'

export const ARRIVAL_MARGIN_MIN = 15

export function trafficCoefficient(time: string, weekday: number): number {
  const [h = 0, m = 0] = time.split(':').map(Number)
  const minutes = h * 60 + m
  if (weekday >= 6) return 1.05
  if (minutes >= 16 * 60 + 30 && minutes < 17 * 60 + 30) return 1.3
  if (minutes >= 17 * 60 + 30 && minutes < 19 * 60) return 1.45
  if (minutes >= 19 * 60 && minutes < 19 * 60 + 45) return 1.2
  if (minutes >= 19 * 60 + 45 && minutes < 21 * 60) return 1.08
  return 1
}

/** Heure de départ conseillée pour arriver 15 min avant le coup d'envoi */
export function departureAdvice(kickoff: string, freeFlowSeconds: number, timezone: string) {
  const arrival = new Date(kickoff).getTime() - ARRIVAL_MARGIN_MIN * 60_000
  const coefficientAt = (instant: number) => {
    const { day, time } = localParts(instant, timezone)
    return trafficCoefficient(time, isoWeekday(day))
  }
  const firstGuess = arrival - freeFlowSeconds * 1000
  const coefficient = coefficientAt(firstGuess)
  const durationMin = Math.ceil((freeFlowSeconds * coefficient) / 60)
  return {
    coefficient,
    durationMin,
    departure: new Date(arrival - durationMin * 60_000).toISOString(),
    arrival: new Date(arrival).toISOString(),
  }
}
