import { isCoordinate, wrapLongitude, type Coordinate } from './map/geography'
import { maxLegWaypoints } from './routePaths'

const maxTrackBytes = 2_000_000
const disconnected = 'This file contains disconnected lines. Export a single continuous track or route.'

function asObject(value: unknown) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function geoJsonLine(value: unknown): Coordinate[] {
  if (!Array.isArray(value) || value.length < 2) throw new Error('Each GeoJSON line needs at least two positions.')
  return value.map(position => {
    const coordinate: unknown = Array.isArray(position) ? position.slice(0, 2) : null
    if (!isCoordinate(coordinate)) throw new Error('GeoJSON positions must contain longitude and latitude in decimal degrees.')
    return coordinate
  })
}

function geoJsonLines(text: string): Coordinate[][] {
  let data: ReturnType<typeof asObject>
  try {
    data = asObject(JSON.parse(text))
  } catch {
    throw new Error('This file could not be read as GeoJSON.')
  }
  if (!data) throw new Error('This file could not be read as GeoJSON.')

  let geometries: unknown[] = [data]
  if (data.type === 'FeatureCollection') {
    if (!Array.isArray(data.features)) throw new Error('This GeoJSON feature collection is invalid.')
    geometries = data.features.map(feature => {
      const entry = asObject(feature)
      if (entry?.type !== 'Feature' || !Object.hasOwn(entry, 'geometry')) {
        throw new Error('This GeoJSON feature collection is invalid.')
      }
      return entry.geometry
    })
  } else if (data.type === 'Feature') {
    geometries = [data.geometry]
  }

  const lines: Coordinate[][] = []
  for (const geometry of geometries) {
    const entry = asObject(geometry)
    if (entry?.type === 'LineString') lines.push(geoJsonLine(entry.coordinates))
    if (entry?.type === 'MultiLineString') {
      if (!Array.isArray(entry.coordinates)) throw new Error('This GeoJSON MultiLineString is invalid.')
      for (const line of entry.coordinates) lines.push(geoJsonLine(line))
    }
  }
  if (!lines.length) throw new Error('Choose a GeoJSON file with a LineString or MultiLineString.')
  return lines
}

function childrenNamed(element: Element, name: string) {
  return Array.from(element.children).filter(child => child.localName === name && child.namespaceURI === element.namespaceURI)
}

function gpxPoints(element: Element, pointName: string): Coordinate[] {
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/
  return childrenNamed(element, pointName).map(point => {
    const latitude = point.getAttribute('lat')?.trim() ?? ''
    const longitude = point.getAttribute('lon')?.trim() ?? ''
    const coordinate = [Number(longitude), Number(latitude)]
    if (!decimal.test(latitude) || !decimal.test(longitude) || !isCoordinate(coordinate)) {
      throw new Error('Every GPX track or route point needs a valid latitude and longitude.')
    }
    return coordinate
  })
}

function gpxLines(text: string): Coordinate[][] {
  if (/<!\s*(?:doctype|entity)\b/i.test(text)) throw new Error('Export the GPX without a DOCTYPE or entity declaration.')
  const root = new DOMParser().parseFromString(text, 'application/xml').documentElement
  if (root.localName !== 'gpx' || root.getElementsByTagNameNS('*', 'parsererror').length) {
    throw new Error('This file could not be read as GPX.')
  }

  const routes = childrenNamed(root, 'rte')
  const tracks = childrenNamed(root, 'trk')
  if (routes.length + tracks.length > 1) throw new Error('This GPX contains multiple tracks or routes. Export just one.')
  if (routes.length) return [gpxPoints(routes[0], 'rtept')]
  if (tracks.length) return childrenNamed(tracks[0], 'trkseg').map(segment => gpxPoints(segment, 'trkpt'))
  throw new Error('Choose a GPX file with a track or route.')
}

function samePosition(a: Coordinate, b: Coordinate) {
  return a[1] === b[1] && (Math.abs(a[1]) === 90 || wrapLongitude(a[0] - b[0]) === 0)
}

function continuousTrack(lines: Coordinate[][]) {
  const track: Coordinate[] = []
  for (const line of lines) {
    const last = track.at(-1)
    if (line.length && last && !samePosition(last, line[0])) throw new Error(disconnected)
    for (const point of line) {
      const previous = track.at(-1)
      if (!previous || !samePosition(previous, point)) track.push(point)
    }
  }
  if (track.length < 2) throw new Error('A track needs at least two different positions.')
  return track
}

type Vector = [number, number, number]

function unitVector([longitude, latitude]: Coordinate): Vector {
  const lon = longitude * Math.PI / 180
  const lat = latitude * Math.PI / 180
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]
}

function dot([ax, ay, az]: Vector, [bx, by, bz]: Vector) {
  return ax * bx + ay * by + az * bz
}

function cross([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
}

function subtract([ax, ay, az]: Vector, [bx, by, bz]: Vector): Vector {
  return [ax - bx, ay - by, az - bz]
}

type Bend = { start: number, end: number, index: number, error: number }

function strongestBend(vectors: Vector[], start: number, end: number): Bend {
  const a = vectors[start]
  const b = vectors[end]
  const chord = subtract(b, a)
  const chordLength = Math.hypot(...chord)
  const normal = cross(a, b)
  const normalLength = Math.hypot(...normal)
  const tangentA = cross(normal, a)
  const tangentB = cross(normal, b)
  let bend = { start, end, index: start + 1, error: -1 }
  let furthest = -chordLength / 2

  for (let index = start + 1; index < end; index++) {
    const point = vectors[index]
    const offset = chordLength > 1e-10 ? dot(point, chord) / chordLength : 0
    const retreat = Math.max(0, furthest - offset)
    furthest = Math.max(furthest, offset)

    let distanceSquared = 2 * (1 - Math.max(dot(a, point), dot(b, point)))
    if (normalLength > 1e-10 && dot(tangentA, point) >= 0 && dot(tangentB, point) <= 0) {
      const across = dot(normal, point) / normalLength
      distanceSquared = 2 * (1 - Math.sqrt(Math.max(0, 1 - across * across)))
    }
    const error = Math.max(distanceSquared, retreat * retreat)
    if (error > bend.error) bend = { start, end, index, error }
  }
  return bend
}

function reduceTrack(track: Coordinate[]) {
  if (track.length <= maxLegWaypoints) return track
  // Keep the endpoints and repeatedly split the section with the biggest bend.
  // Unit vectors keep the error meaningful on either side of the antimeridian.
  const vectors = track.map(unitVector)
  const indices = [0, track.length - 1]
  const bends = [strongestBend(vectors, 0, track.length - 1)]
  const closed = samePosition(track[0], track[track.length - 1])
  while (indices.length < maxLegWaypoints && bends.length) {
    bends.sort((a, b) => b.error - a.error)
    const bend = bends.shift()!
    if (bend.error < 1e-14 && (!closed || indices.length > 2)) break
    indices.push(bend.index)
    if (bend.index - bend.start > 1) bends.push(strongestBend(vectors, bend.start, bend.index))
    if (bend.end - bend.index > 1) bends.push(strongestBend(vectors, bend.index, bend.end))
  }
  const retained = indices.sort((a, b) => a - b).map(index => track[index])
  return retained.filter((point, index) => index === 0 || !samePosition(retained[index - 1], point))
}

export async function importTrack(file: File): Promise<{ waypoints: Coordinate[], pointCount: number }> {
  const extension = /\.(gpx|geojson|json)$/i.exec(file.name)?.[1].toLowerCase()
  if (!extension) throw new Error('Choose a .gpx, .geojson, or .json file.')
  if (file.size === 0) throw new Error('This track file is empty.')
  if (file.size > maxTrackBytes) throw new Error('Choose a track file up to 2 MB.')
  const text = await file.text()
  const track = continuousTrack(extension === 'gpx' ? gpxLines(text) : geoJsonLines(text))
  return { waypoints: reduceTrack(track), pointCount: track.length }
}
