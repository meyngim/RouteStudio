import { Cartesian3, Cartographic, Ellipsoid, HeadingPitchRange } from 'cesium'
import { activeStops, type City, type Project } from '../project'

export const clamp = (value: number) => Math.max(0, Math.min(1, value))
export const ease = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}
const lerp = (start: number, end: number, fraction: number) => start + (end - start) * fraction
const earthRadius = 6371008.8
const radians = Math.PI / 180
const degrees = 180 / Math.PI
const ellipsoid = Ellipsoid.WGS84

function unitVector(city: City) {
  const lon = city.longitude * radians
  const lat = city.latitude * radians
  return new Cartesian3(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat))
}

function leg(from: City, to: City, flight: boolean) {
  const start = unitVector(from)
  const finish = unitVector(to)
  const normal = Cartesian3.cross(start, finish, new Cartesian3())
  const sinAngle = Cartesian3.magnitude(normal)
  const cosAngle = Cartesian3.dot(start, finish)
  const angle = Math.atan2(sinAngle, cosAngle)
  if (sinAngle < 1e-12) {
    const reference = Math.abs(start.z) > 0.8 ? Cartesian3.UNIT_X : Cartesian3.UNIT_Z
    Cartesian3.cross(start, reference, normal)
  }
  const tangent = Cartesian3.normalize(Cartesian3.cross(normal, start, normal), normal)
  const distance = angle * earthRadius
  const arch = flight ? Math.min(450000, distance * 0.055) : Math.min(24000, distance * 0.008)

  function at(fraction: number, elevated = false) {
    const turn = fraction * angle
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    const x = cos * start.x + sin * tangent.x
    const y = cos * start.y + sin * tangent.y
    const z = cos * start.z + sin * tangent.z
    const height = elevated ? arch * Math.sin(fraction * Math.PI) : 0
    return Cartesian3.fromRadians(Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y)), height)
  }
  return { at, distance }
}

export function createMotion(project: Project) {
  const stops = activeStops(project)
  const legs = stops.slice(1).map((city, index) => leg(stops[index], city, project.preset === 'flight'))
  const sampleCount = legs.length * 80
  const stopPositions = stops.map(city => Cartesian3.fromDegrees(city.longitude, city.latitude))
  const route = legs.length ? Array.from({ length: sampleCount + 1 }, (_, index) => {
    const legIndex = Math.min(legs.length - 1, Math.floor(index / 80))
    return legs[legIndex].at(index / 80 - legIndex, true)
  }) : []

  function location(progress: number) {
    if (!legs.length) return stopPositions[0]
    const step = clamp(progress) * legs.length
    const index = Math.min(legs.length - 1, Math.floor(step))
    return legs[index].at(step - index)
  }

  const area = Array.from({ length: Math.max(1, legs.length * 4 + 1) }, (_, index) => {
    const cartographic = ellipsoid.cartesianToCartographic(location(legs.length ? index / (legs.length * 4) : 0))!
    return [cartographic.longitude * degrees, cartographic.latitude * degrees] as const
  })

  function frame(seconds: number, settings: Project) {
    const t = clamp(seconds / settings.duration)
    const distance = settings.zoom * 1000
    if (!legs.length) {
      const settle = ease((t - 0.05) / 0.77)
      return {
        position: stopPositions[0],
        camera: new HeadingPitchRange(lerp(-0.21, 0.06, settle), lerp(-1.2, -1.48, settle),
          lerp(settings.format === 'portrait' ? 6_500_000 : 5_000_000, distance, settle)),
        travel: 0,
        highlights: new Map([[stops[0].code, 0.42 * ease((t - 0.28) / 0.5)]]),
      }
    }

    const pullBack = ease((t - 0.075) / 0.31)
    const pushIn = ease((t - 0.56) / 0.36)
    const wide = pullBack * (1 - pushIn)
    const travel = ease((t - 0.16) / 0.57)
    const tracking = 0.38 * pullBack + 0.23 * ease((t - 0.33) / 0.27) + 0.39 * pushIn
    const longestLeg = Math.max(...legs.map(segment => segment.distance))
    const factor = settings.format === 'portrait' ? 2.08 : 1.52
    const overview = Math.max(distance * 1.38, Math.min(12_500_000, longestLeg * factor))
    const range = distance * Math.pow(overview / distance, wide)
    const highlights = new Map<string, number>()
    highlights.set(stops[0].code, 0.38 * (1 - ease((t - 0.15) / 0.21)))
    for (let index = 1; index < stops.length - 1; index += 1) {
      const proximity = 1 - Math.min(1, Math.abs(travel * legs.length - index) * 2.5)
      highlights.set(stops[index].code, Math.max(highlights.get(stops[index].code) ?? 0, proximity * 0.27))
    }
    const destination = stops.at(-1)!
    highlights.set(destination.code, Math.max(highlights.get(destination.code) ?? 0, 0.38 * ease((t - 0.61) / 0.22)))
    return {
      position: location(tracking),
      camera: new HeadingPitchRange(lerp(-0.11, 0.08, t), lerp(-1.46, -1.19, wide), range),
      travel,
      highlights,
    }
  }

  return { stops, stopPositions, route, area, frame }
}

export type Motion = ReturnType<typeof createMotion>
