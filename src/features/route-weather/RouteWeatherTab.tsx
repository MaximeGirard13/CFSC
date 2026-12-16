import { useApp } from '@/context/AppContext'
import { RouteCard } from './RouteCard'
import { WeatherStrip } from './WeatherStrip'

export default function RouteWeatherTab() {
  const { week } = useApp()
  // Trajet : toujours le prochain match ; météo : le match choisi dans le bandeau
  return (
    <>
      <RouteCard kickoff={week.nextMatch?.scheduled_at} />
      <WeatherStrip match={week.match} />
    </>
  )
}
