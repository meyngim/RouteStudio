import { easeProgress } from './cameraTrack'
import { parseTrigger, resolveTrigger, type Trigger } from './effects'
import { isCoordinate, type Coordinate } from './map/geography'
import type { Project } from './project'
import { legEasings, maxTimelineFrames, type LegTiming } from './timeline'

export type LandStyle = {
  outline?: { name: string, ring: Coordinate[] }
  height: number
  top: string
  sides: string
  trigger: Trigger
  rise: number
  hold: number
  lower: number
  easing: LegTiming['easing']
}
export const maxRaisedAreas = 4
export const maxOutlinePoints = 48
export const outlineNameLimit = 60
const maxOutlineSpan = 45

export function outlineLongitude(longitude: number, origin: number) {
  const difference = longitude - origin
  return difference - 360 * Math.floor((difference + 180) / 360) + origin
}

function turn(a: Coordinate, b: Coordinate, c: Coordinate) {
  const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  return Math.abs(cross) < 1e-12 ? 0 : Math.sign(cross)
}

function between(p: Coordinate, a: Coordinate, b: Coordinate) {
  return p.every((coordinate, i) => coordinate >= Math.min(a[i], b[i]) && coordinate <= Math.max(a[i], b[i]))
}

export function outlineError(ring: Coordinate[]) {
  if (ring.length < 3 || ring.length > maxOutlinePoints) return 'Use 3–' + maxOutlinePoints + ' corners.'
  const origin = ring[0][0]
  const points = ring.map(([lon, lat]): Coordinate => [outlineLongitude(lon, origin), lat])
  const longitudes = points.map(([lon]) => lon)
  const latitudes = points.map(([, lat]) => lat)
  if (Math.max(...longitudes) - Math.min(...longitudes) > maxOutlineSpan
    || Math.max(...latitudes) - Math.min(...latitudes) > maxOutlineSpan) return 'Keep the outline within 45° of longitude and latitude.'
  if (new Set(points.map(point => point.join(','))).size !== points.length) return 'Use a different place for each corner.'
  let area = 0
  for (const [i, a] of points.entries()) {
    const b = points[(i + 1) % points.length]
    area += (a[0] - origin) * (b[1] - points[0][1]) - (b[0] - origin) * (a[1] - points[0][1])
    for (let j = i + 2; j < points.length; j++) {
      if (i === 0 && j === points.length - 1) continue
      const c = points[j]
      const d = points[(j + 1) % points.length]
      const abc = turn(a, b, c), abd = turn(a, b, d), cda = turn(c, d, a), cdb = turn(c, d, b)
      if ((abc * abd < 0 && cda * cdb < 0) || (abc === 0 && between(c, a, b))
        || (abd === 0 && between(d, a, b)) || (cda === 0 && between(a, c, d)) || (cdb === 0 && between(b, c, d))) {
        return 'The outline crosses itself. Remove or redraw corners.'
      }
    }
  }
  if (Math.abs(area) < 0.000002) return 'Draw a larger area with corners that form a polygon.'
}

function parseOutline(value: unknown): NonNullable<LandStyle['outline']> {
  if (!record(value) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > outlineNameLimit
    || !Array.isArray(value.ring) || value.ring.length > maxOutlinePoints || !value.ring.every(isCoordinate) || outlineError(value.ring)) {
    throw new Error('This project has an invalid custom outline.')
  }
  return { name: value.name.trim(), ring: value.ring }
}

export const landHeight = { min: 10, max: 220, step: 5 }

export function sampleLand(project: Project, frame: number, style: LandStyle) {
  const start = resolveTrigger(project, style.trigger)
  if (start === undefined || frame <= start) return 0
  const time = frame - start
  if (time < style.rise) return style.height * 1000 * easeProgress(time / style.rise, style.easing)
  if (!style.lower || time <= style.rise + style.hold) return style.height * 1000
  const falling = (time - style.rise - style.hold) / style.lower
  return style.height * 1000 * (1 - easeProgress(Math.min(1, falling), style.easing))
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function color(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
}

export function parseLand(value: unknown, version: number): Record<string, LandStyle> {
  if (!record(value) || Object.keys(value).length > maxRaisedAreas) throw new Error('This project has invalid raised land settings.')
  return Object.fromEntries(Object.entries(value).map(([code, style]) => {
    const custom = version >= 9 && /^custom-[a-f0-9-]{36}$/.test(code)
    const validArea = custom || /^[A-Z0-9]{3}$/.test(code) || (version >= 8 && /^region-(?:KHM|JPN)-[0-9]{4}$/.test(code))
    if (!validArea || !record(style)
      || !integer(style.height, landHeight.min, landHeight.max) || !color(style.top) || !color(style.sides)
      || !integer(style.rise, 1, maxTimelineFrames) || !integer(style.hold, 0, maxTimelineFrames)
      || !integer(style.lower, 0, maxTimelineFrames) || typeof style.easing !== 'string' || !Object.hasOwn(legEasings, style.easing)) {
      throw new Error('This project has an invalid raised area.')
    }
    return [code, { ...(custom && { outline: parseOutline(style.outline) }), height: style.height, top: style.top, sides: style.sides, trigger: parseTrigger(style.trigger),
      rise: style.rise, hold: style.hold, lower: style.lower, easing: style.easing as LandStyle['easing'] }]
  }))
}
