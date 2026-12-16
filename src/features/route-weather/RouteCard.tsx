import { Car, Navigation } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Button, Card, buttonClass } from '@/components/ui/basics'
import { Toggle } from '@/components/ui/forms'
import { useApp } from '@/context/AppContext'
import { ARRIVAL_MARGIN_MIN, departureAdvice } from '@/domain/traffic'
import { formatShortDate, formatTime } from '@/domain/weeks'
import { useUpdateMe } from '@/features/profile/useUpdateMe'
import { errorMessage } from '@/lib/supabase'
import { drivingRoute, googleMapsUrl, wazeUrl, type Route } from '@/services/geoRoutingApi'
import { AddressAutocomplete } from './AddressAutocomplete'

// Leaflet n'est chargé que si la carte s'affiche
const RouteMap = lazy(() => import('./RouteMap'))

export function RouteCard({ kickoff }: { kickoff: string | undefined }) {
  const { me, group, timezone } = useApp()
  const { busy, update } = useUpdateMe()
  const [address, setAddress] = useState(me.home_address ?? '')
  const [result, setResult] = useState<{ route?: Route; error?: string }>({})
  const venue = { lat: group.venue_lat, lon: group.venue_lon }
  const { home_lat: lat, home_lon: lon, allow_external_geocoding: consent } = me
  const ends = useMemo(() => lat === null || lon === null ? null : {
    home: [lat, lon] as [number, number],
    venue: [group.venue_lat, group.venue_lon] as [number, number],
  }, [lat, lon, group.venue_lat, group.venue_lon])

  useEffect(() => {
    setResult({})
    if (!consent || lat === null || lon === null) return
    const controller = new AbortController()
    drivingRoute({ lat, lon }, { lat: group.venue_lat, lon: group.venue_lon }, controller.signal)
      .then((route) => setResult({ route }))
      .catch((error) => !controller.signal.aborted && setResult({ error: errorMessage(error) }))
    return () => controller.abort()
  }, [consent, lat, lon, group.venue_lat, group.venue_lon])

  const advice = result.route && kickoff
    ? departureAdvice(kickoff, result.route.durationSeconds, timezone)
    : null

  return (
    <Card title={<><Car className="size-5 text-sky-300" /> Trajet</>}>
      <p className="mb-3 text-sm text-slate-300">
        <strong>{group.venue_name}</strong><br />{group.venue_address}
      </p>
      <Toggle label="Calculer mon trajet" disabled={busy} checked={consent}
        description="Utilise l’API Adresse, OSRM et OpenStreetMap (détails dans la charte RGPD)."
        onChange={(v) => void update({ allow_external_geocoding: v })} />

      {consent && (
        <div className="mt-2 space-y-2">
          <AddressAutocomplete value={address} suggest onChange={setAddress}
            onSelect={(a) => {
              setAddress(a.label)
              void update({ home_address: a.label, home_lat: a.lat, home_lon: a.lon }, 'Adresse enregistrée')
            }} />
          {lat === null && <p className="text-xs text-slate-400">Choisis ton adresse dans la liste proposée.</p>}
          {lat !== null && (
            <Button small variant="ghost" disabled={busy}
              onClick={() => { setAddress(''); void update({ home_address: null, home_lat: null, home_lon: null }) }}>
              Effacer mon adresse
            </Button>
          )}
        </div>
      )}

      {result.error && <p role="alert" className="mt-2 text-sm text-rose-300">{result.error}</p>}
      {advice && result.route && (
        <div className="mt-3 rounded-2xl bg-sky-500/10 p-4 text-center">
          <p className="text-xs text-slate-300">Départ conseillé le {formatShortDate(kickoff!, timezone)}</p>
          <p className="text-4xl font-black text-sky-300">{formatTime(advice.departure, timezone)}</p>
          <p className="text-xs text-slate-400">
            {result.route.distanceKm.toFixed(1)} km · environ {advice.durationMin} min
            (trafic ×{advice.coefficient.toLocaleString('fr-FR')}) · arrivée {ARRIVAL_MARGIN_MIN} min avant
          </p>
        </div>
      )}

      {consent && result.route && ends && (
        <Suspense fallback={<div className="mt-3 h-52 animate-pulse rounded-2xl bg-slate-800" />}>
          <RouteMap path={result.route.path} home={ends.home} venue={ends.venue} />
        </Suspense>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a className={buttonClass('secondary')} href={wazeUrl(venue)} target="_blank" rel="noreferrer">
          <Navigation className="size-4" /> Waze
        </a>
        <a className={buttonClass('secondary')} href={googleMapsUrl(venue)} target="_blank" rel="noreferrer">
          <Navigation className="size-4" /> Google Maps
        </a>
      </div>
    </Card>
  )
}
