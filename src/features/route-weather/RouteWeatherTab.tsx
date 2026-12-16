import { useApp } from '@/context/AppContext'
import { RouteCard } from './RouteCard'
import { WeatherStrip } from './WeatherStrip'

export default function RouteWeatherTab() {
  const { week } = useApp()
  // Trajet et météo : le match choisi dans le bandeau
  return (
    <>
      <RouteCard kickoff={week.match?.scheduled_at} />
      <WeatherStrip match={week.match} />
    </>
  )
}
