import { assetUrl, phnomPenh, tokyo, type City } from '../project'

export type Coordinate = [longitude: number, latitude: number]
export function isCoordinate(point: unknown): point is Coordinate {
  return Array.isArray(point) && point.length === 2
    && typeof point[0] === 'number' && Math.abs(point[0]) <= 180
    && typeof point[1] === 'number' && Math.abs(point[1]) <= 90
}

export type MapProjection = (longitude: number, latitude: number) => { x: number, y: number } | undefined

export type Polygon = Coordinate[][]
export type GeographicLabel = {
  id: string
  name: string
  detail: string
  kind: 'countries' | 'regions' | 'cities'
  longitude: number
  latitude: number
  priority: number
  cityId?: string
  code?: string
}
export type AdminBoundary = { code: string, points: Coordinate[] }
type GeographicData = { labels: GeographicLabel[], borders: AdminBoundary[] }

export async function loadMapData<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(assetUrl('maps/' + path), { signal })
  if (!response.ok) throw new Error('Map data could not be loaded. Try again.')
  return response.json()
}

let catalog: Promise<City[]> | undefined
export function getCities() {
  catalog ??= loadMapData<City[]>('cities.json').then(cities => [phnomPenh, tokyo, ...cities]).catch(error => {
    catalog = undefined
    throw error
  })
  return catalog
}

let geographicData: Promise<GeographicData> | undefined
export function getGeography() {
  geographicData ??= Promise.all([loadMapData<GeographicData>('geography.json'), getCities()]).then(([data, cities]) => {
    const cityLabels: GeographicLabel[] = cities.map((city, index) => ({
      id: 'city-' + city.id, cityId: city.id, code: city.code, name: city.name, detail: 'City, ' + city.country,
      longitude: city.longitude, latitude: city.latitude, kind: 'cities', priority: 3 + index / 500,
    }))
    return { ...data, labels: [...data.labels, ...cityLabels].sort((a, b) => a.priority - b.priority) }
  }).catch(error => {
    geographicData = undefined
    throw error
  })
  return geographicData
}

export function normalizePlace(text: string) {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().trim()
}

export function wrapLongitude(longitude: number) {
  return longitude - 360 * Math.floor((longitude + 180) / 360)
}
