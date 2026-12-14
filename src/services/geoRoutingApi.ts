// Géocodage (Base Adresse Nationale, service Géoplateforme) et itinéraire (OSRM)
// Appelé uniquement avec le consentement « géocodage externe ».

const GEOCODER = 'https://data.geopf.fr/geocodage/search'
const ROUTER = 'https://router.project-osrm.org/route/v1/driving'

export type Address = { label: string; lat: number; lon: number }
/** Tracé en [lat, lon], dans l'ordre du trajet */
export type Route = { distanceKm: number; durationSeconds: number; path: [number, number][] }

type GeocodeResponse = {
  features: { geometry: { coordinates: [number, number] }; properties: { label: string } }[]
}

export async function searchAddress(query: string, signal?: AbortSignal): Promise<Address[]> {
  const params = new URLSearchParams({ q: query, limit: '5', autocomplete: '1' })
  const response = await fetch(`${GEOCODER}?${params}`, { signal })
  if (!response.ok) throw new Error('Recherche d’adresse indisponible')
  const data = (await response.json()) as GeocodeResponse
  return data.features.map(({ geometry, properties }) => ({
    label: properties.label,
    lon: geometry.coordinates[0],
    lat: geometry.coordinates[1],
  }))
}

type Point = { lat: number; lon: number }

export async function drivingRoute(from: Point, to: Point, signal?: AbortSignal): Promise<Route> {
  const url = `${ROUTER}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=simplified&geometries=geojson`
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Calcul d’itinéraire indisponible')
  const data = (await response.json()) as {
    routes?: { distance: number; duration: number; geometry?: { coordinates: [number, number][] } }[]
  }
  const route = data.routes?.[0]
  if (!route) throw new Error('Aucun itinéraire trouvé')
  return {
    distanceKm: route.distance / 1000,
    durationSeconds: route.duration,
    path: (route.geometry?.coordinates ?? []).map(([lon, lat]) => [lat, lon]),
  }
}

export const wazeUrl = ({ lat, lon }: Point) => `https://waze.com/ul?ll=${lat},${lon}&navigate=yes`

export const googleMapsUrl = ({ lat, lon }: Point) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
