import { afterEach, describe, expect, it, vi } from 'vitest'
import { drivingRoute } from './geoRoutingApi'

afterEach(() => vi.unstubAllGlobals())

describe('drivingRoute', () => {
  it('demande le tracé à OSRM et le renvoie en [lat, lon]', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      routes: [{ distance: 12_300, duration: 900, geometry: { coordinates: [[5.4, 43.3], [5.5, 43.4]] } }],
    })))
    vi.stubGlobal('fetch', fetchMock)

    const route = await drivingRoute({ lat: 43.3, lon: 5.4 }, { lat: 43.4, lon: 5.5 })

    expect(fetchMock.mock.calls[0]?.[0]).toContain('/5.4,43.3;5.5,43.4?overview=simplified&geometries=geojson')
    expect(route).toEqual({ distanceKm: 12.3, durationSeconds: 900, path: [[43.3, 5.4], [43.4, 5.5]] })
  })

  it('garde la distance et la durée si le tracé manque', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      routes: [{ distance: 1000, duration: 60 }],
    }))))
    expect((await drivingRoute({ lat: 0, lon: 0 }, { lat: 1, lon: 1 })).path).toEqual([])
  })
})
