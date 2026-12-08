// Prévisions Open-Meteo autour du match, par tranches de 30 minutes

export type WeatherSlot = {
  time: string
  temperature: number
  apparent: number
  rain: number
  wind: number
  code: number
  isDay: boolean
}

const VARIABLES = 'temperature_2m,apparent_temperature,precipitation_probability,wind_speed_10m,weather_code,is_day'
const HALF_HOUR = 1800

/** De 30 min avant le coup d'envoi à 2 h 30 après */
export function slotTimes(kickoff: string) {
  const start = Math.round(new Date(kickoff).getTime() / 1000 / 900) * 900 - HALF_HOUR
  return Array.from({ length: 7 }, (_, i) => start + i * HALF_HOUR)
}

type Response15 = { minutely_15?: Record<string, (number | null)[]> }

export async function matchForecast(lat: number, lon: number, kickoff: string, signal?: AbortSignal) {
  const times = slotTimes(kickoff)
  const iso = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16)
  const params = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), minutely_15: VARIABLES, timeformat: 'unixtime',
    start_minutely_15: iso(times[0]!), end_minutely_15: iso(times.at(-1)!),
  })
  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal })
  if (!response.ok) throw new Error('Prévisions pas encore disponibles pour cette date')
  const data = ((await response.json()) as Response15).minutely_15
  if (!data) throw new Error('Prévisions indisponibles')

  return times.flatMap((time): WeatherSlot[] => {
    const i = data.time?.indexOf(time) ?? -1
    const value = (name: string) => data[name]?.[i]
    const temperature = value('temperature_2m')
    if (i < 0 || temperature === null || temperature === undefined) return []
    return [{
      time: new Date(time * 1000).toISOString(),
      temperature,
      apparent: value('apparent_temperature') ?? temperature,
      rain: value('precipitation_probability') ?? 0,
      wind: value('wind_speed_10m') ?? 0,
      code: value('weather_code') ?? 0,
      isDay: value('is_day') === 1,
    }]
  })
}
