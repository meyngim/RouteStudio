import type { City } from './project'
import { isCoordinate, wrapLongitude, type Coordinate } from './map/geography'

export type LegPath = { from: string, to: string, waypoints: Coordinate[] }
export const maxLegWaypoints = 16

export function waypointError(points: Coordinate[]) {
  if (points.length < 1 || points.length > maxLegWaypoints) return 'Use 1–' + maxLegWaypoints + ' waypoints.'
  if (points.slice(1).some(([lon, lat], index) => lat === points[index][1] && wrapLongitude(lon - points[index][0]) === 0)) {
    return 'Place neighboring waypoints in different locations.'
  }
}

export function legWaypoints(paths: LegPath[], from: string, to: string) {
  return paths.find(path => path.from === from && path.to === to)?.waypoints
}

export function parseRoutePaths(value: unknown, stops: City[]): LegPath[] {
  const ids = new Set(stops.map(stop => stop.id))
  const pairs = new Set<string>()
  const invalid = () => new Error('This project has invalid route waypoints.')
  if (!Array.isArray(value) || value.length > ids.size * (ids.size - 1)) throw invalid()
  return value.map(path => {
    if (typeof path !== 'object' || path === null || Array.isArray(path)) throw invalid()
    const { from, to, waypoints } = path as Record<string, unknown>
    const pair = JSON.stringify([from, to])
    if (typeof from !== 'string' || typeof to !== 'string' || from === to || !ids.has(from) || !ids.has(to)
      || pairs.has(pair) || !Array.isArray(waypoints) || waypoints.length > maxLegWaypoints
      || !waypoints.every(isCoordinate) || waypointError(waypoints)) throw invalid()
    pairs.add(pair)
    return { from, to, waypoints }
  })
}
