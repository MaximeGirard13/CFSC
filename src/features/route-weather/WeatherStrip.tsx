import {
  Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun,
  Droplets, Moon, Sun, Wind,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Card, Spinner } from '@/components/ui/basics'
import { useApp } from '@/context/AppContext'
import { aperoNote } from '@/domain/aperoNote'
import { formatShortDate, formatTime, localParts, toInstant } from '@/domain/weeks'
import { errorMessage } from '@/lib/supabase'
import { matchForecast, type WeatherSlot } from '@/services/weatherApi'

/** Codes météo WMO */
function weatherIcon(code: number, isDay: boolean) {
  if (code === 0) return isDay ? Sun : Moon
  if (code <= 2) return isDay ? CloudSun : CloudMoon
  if (code === 3) return Cloud
  if (code <= 48) return CloudFog
  if (code <= 57) return CloudDrizzle
  if (code <= 67 || (code >= 80 && code <= 82)) return CloudRain
  if (code <= 86) return CloudSnow
  return CloudLightning
}

/** Heure de début des prévisions le jour du match (heure locale du groupe) */
const WEATHER_START_TIME = '20:30'

export function WeatherStrip({ kickoff }: { kickoff: string | undefined }) {
  const { group, timezone } = useApp()
  const [state, setState] = useState<{ slots?: WeatherSlot[]; error?: string }>({})
  const start = kickoff && toInstant(localParts(kickoff, timezone).day, WEATHER_START_TIME, timezone)

  useEffect(() => {
    setState({})
    if (!start) return
    const controller = new AbortController()
    matchForecast(group.venue_lat, group.venue_lon, start, controller.signal)
      .then((slots) => setState({ slots }))
      .catch((error) => !controller.signal.aborted && setState({ error: errorMessage(error) }))
    return () => controller.abort()
  }, [group.venue_lat, group.venue_lon, start])

  const note = state.slots && aperoNote(state.slots)

  if (!kickoff) return <Card title="Météo">Aucun match à venir.</Card>

  return (
    <Card title={`Météo du ${formatShortDate(kickoff, timezone)}`}>
      {state.error && <p className="text-sm text-slate-400">{state.error}</p>}
      {!state.error && !state.slots && <Spinner />}
      {state.slots?.length === 0 && <p className="text-sm text-slate-400">Prévisions pas encore disponibles.</p>}
      {note && <p className="mb-3 text-sm italic text-emerald-300">🍻 {note}</p>}
      <ul className="grid grid-cols-4 gap-2">
        {state.slots?.map((slot) => {
          const Icon = weatherIcon(slot.code, slot.isDay)
          return (
            <li key={slot.time} className="flex min-w-0 flex-col items-center gap-1 rounded-2xl bg-slate-800 p-2 text-xs">
              <span className="font-bold">{formatTime(slot.time, timezone)}</span>
              <Icon className="size-7 text-amber-300" />
              <span className="text-lg font-black">{Math.round(slot.temperature)}°</span>
              <span className="text-slate-400">ress. {Math.round(slot.apparent)}°</span>
              <span className="flex items-center gap-1 text-sky-300"><Droplets className="size-3" />{slot.rain} %</span>
              <span className="flex items-center gap-1 text-slate-300"><Wind className="size-3" />{Math.round(slot.wind)}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[11px] text-slate-500">Vent en km/h · Données Open-Meteo</p>
    </Card>
  )
}
