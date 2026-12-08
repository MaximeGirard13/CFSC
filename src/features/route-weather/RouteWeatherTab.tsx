import { useApp } from '@/context/AppContext'
import { RouteCard } from './RouteCard'
import { WeatherStrip } from './WeatherStrip'

export default function RouteWeatherTab() {
  const { week } = useApp()
  // Toujours le prochain match, quelle que soit la semaine affichée
  const match = week.nextMatch
  return (
    <>
      <RouteCard kickoff={match?.scheduled_at} />
      <WeatherStrip kickoff={match?.scheduled_at} />
    </>
  )
}
