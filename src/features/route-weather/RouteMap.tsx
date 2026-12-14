import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'

type LatLon = [number, number]

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'

/** Petite carte du trajet domicile → terrain (tuiles OpenStreetMap, tracé OSRM) */
export default function RouteMap({ path, home, venue }: { path: LatLon[]; home: LatLon; venue: LatLon }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!container.current) return
    const map = L.map(container.current, {
      // Sur téléphone, un doigt fait défiler la page, pas la carte
      dragging: !L.Browser.mobile,
      scrollWheelZoom: false,
      attributionControl: true,
    })
    L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map)

    const line = path.length > 1 ? path : [home, venue]
    L.polyline(line, { color: '#38bdf8', weight: 5, opacity: 0.9 }).addTo(map)
    L.circleMarker(home, { radius: 7, color: '#0f172a', weight: 2, fillColor: '#f8fafc', fillOpacity: 1 })
      .bindTooltip('Chez toi').addTo(map)
    L.circleMarker(venue, { radius: 8, color: '#0f172a', weight: 2, fillColor: '#38bdf8', fillOpacity: 1 })
      .bindTooltip('Terrain').addTo(map)
    map.fitBounds(L.latLngBounds([...line, home, venue]), { padding: [24, 24] })

    return () => { map.remove() }
  }, [path, home, venue])

  return (
    <div ref={container} role="img" aria-label="Carte du trajet jusqu’au terrain"
      className="relative isolate z-0 mt-3 h-52 overflow-hidden rounded-2xl border border-slate-800 bg-slate-800" />
  )
}
