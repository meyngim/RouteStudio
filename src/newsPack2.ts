import { parseTrigger, resolveTrigger, type Trigger } from './effects'
import { isCoordinate, wrapLongitude, type Coordinate } from './map/geography'
import type { Project } from './project'
import { frameCount, maxTimelineFrames } from './timeline'

export const maxControlZones = 12
export const zoneNameLimit = 64
export const maxZonePoints = 64
export const zoneHatches = { none: 'Solid fill', diagonal: 'Diagonal hatch', cross: 'Cross hatch' } as const
export const frontLineStyles = { solid: 'Solid border', dashed: 'Dashed line', jagged: 'Front line (jagged)' } as const

export type ControlZone = {
  id: string
  name: string
  ring: Coordinate[]
  morphRing?: Coordinate[]
  fill: string
  opacity: number
  border: string
  hatch: keyof typeof zoneHatches
  frontLine: keyof typeof frontLineStyles
  start: Trigger
  length: number
  morphDelay: number
  morphDuration: number
  source: string
  asOf: string
}

export const maxRangeRings = 16
export const rangeNameLimit = 64
export const rangeRadiusLimits = { min: 10, max: 6000 }
export type RangeUnit = 'km' | 'mi'

export type RangeRing = {
  id: string
  name: string
  center: Coordinate
  radiusKm: number
  unit: RangeUnit
  color: string
  fillOpacity: number
  sweep: boolean
  showLabel: boolean
  start: Trigger
  length: number
}

export const maxUnitSymbols = 32
export const unitNameLimit = 48
export const unitSizeLimits = { min: 22, max: 72, step: 2 }

export const unitSymbolRegistry = {
  infantry: { label: 'Infantry' },
  armor: { label: 'Armor' },
  artillery: { label: 'Artillery' },
  air: { label: 'Aviation' },
  naval: { label: 'Naval' },
  hq: { label: 'HQ / Command' },
  drone: { label: 'Drone / UAV' },
} as const
export type UnitSymbolKind = keyof typeof unitSymbolRegistry

export const unitAffiliations = {
  friendly: { label: 'Blue (Friendly)', color: '#4a9eff', frame: 'rect' as const },
  hostile: { label: 'Red (Force)', color: '#e04f4f', frame: 'diamond' as const },
  neutral: { label: 'Amber (Neutral)', color: '#f2b84b', frame: 'square' as const },
  unknown: { label: 'Slate (Unknown)', color: '#94a3b8', frame: 'quatrefoil' as const },
} as const
export type UnitAffiliation = keyof typeof unitAffiliations

export type UnitSymbol = {
  id: string
  name: string
  position: Coordinate
  symbol: UnitSymbolKind
  affiliation: UnitAffiliation
  size: number
  showLabel: boolean
  start: Trigger
  length: number
}

export type EditorialSettings = {
  neutralDefaults: boolean
  requireSourceInPack: boolean
  disclaimer: string
}

export const defaultEditorial: EditorialSettings = {
  neutralDefaults: false,
  requireSourceInPack: false,
  disclaimer: '',
}

const idPattern = /^[a-z0-9-]{1,80}$/i
const colorPattern = /^#[\da-f]{6}$/i
const earthRadiusKm = 6371.0088
const rad = Math.PI / 180
const deg = 180 / Math.PI

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isColor(value: unknown): value is string {
  return typeof value === 'string' && colorPattern.test(value)
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function intIn(value: unknown, min: number, max: number): value is number {
  return numberIn(value, min, max) && Number.isInteger(value)
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function zoneRange(project: Project, zone: ControlZone) {
  const start = resolveTrigger(project, zone.start)
  if (start === undefined) return undefined
  return { start, end: Math.min(frameCount(project), start + zone.length) }
}

export function rangeRingRange(project: Project, ring: RangeRing) {
  const start = resolveTrigger(project, ring.start)
  if (start === undefined) return undefined
  return { start, end: Math.min(frameCount(project), start + ring.length) }
}

export function unitRange(project: Project, unit: UnitSymbol) {
  const start = resolveTrigger(project, unit.start)
  if (start === undefined) return undefined
  return { start, end: Math.min(frameCount(project), start + unit.length) }
}

function resampleClosedRing(ring: Coordinate[], count: number, refLon: number): Coordinate[] {
  const unwrapped = ring.map(([lon, lat]): Coordinate => [refLon + wrapLongitude(lon - refLon), lat])
  const closed = [...unwrapped, unwrapped[0]]
  const cum = [0]
  let total = 0
  for (let i = 1; i < closed.length; i += 1) {
    total += Math.hypot(closed[i][0] - closed[i - 1][0], closed[i][1] - closed[i - 1][1])
    cum.push(total)
  }
  if (total <= 1e-9) return Array.from({ length: count }, () => unwrapped[0])
  const out: Coordinate[] = []
  for (let s = 0; s < count; s += 1) {
    const target = (s / count) * total
    const idx = cum.findIndex(v => v >= target)
    if (idx <= 0) {
      out.push(closed[0])
      continue
    }
    const seg = cum[idx] - cum[idx - 1]
    const f = seg > 0 ? (target - cum[idx - 1]) / seg : 0
    out.push([
      closed[idx - 1][0] + (closed[idx][0] - closed[idx - 1][0]) * f,
      closed[idx - 1][1] + (closed[idx][1] - closed[idx - 1][1]) * f,
    ])
  }
  return out
}

export function interpolateZoneRing(ringA: Coordinate[], ringB: Coordinate[] | undefined, t: number): Coordinate[] {
  if (!ringB || ringB.length < 3 || t <= 0) return ringA
  if (t >= 1) return ringB
  const count = Math.max(ringA.length, ringB.length, 24)
  const refLon = ringA[0][0]
  const a = resampleClosedRing(ringA, count, refLon)
  const b = resampleClosedRing(ringB, count, refLon)
  return a.map(([lonA, latA], i): Coordinate => [
    wrapLongitude(lonA + (b[i][0] - lonA) * t),
    clamp(latA + (b[i][1] - latA) * t, -89.9, 89.9),
  ])
}

export function geodesicCircle(center: Coordinate, radiusKm: number, steps = 64): Coordinate[] {
  const lon1 = center[0] * rad
  const lat1 = center[1] * rad
  const d = radiusKm / earthRadiusKm
  const sinD = Math.sin(d)
  const cosD = Math.cos(d)
  const sinLat = Math.sin(lat1)
  const cosLat = Math.cos(lat1)

  const points: Coordinate[] = []
  for (let i = 0; i < steps; i += 1) {
    const brng = (i / steps) * Math.PI * 2
    const lat2 = Math.asin(clamp(sinLat * cosD + cosLat * sinD * Math.cos(brng), -1, 1))
    const lon2 = lon1 + Math.atan2(Math.sin(brng) * sinD * cosLat, cosD - sinLat * Math.sin(lat2))
    points.push([wrapLongitude(lon2 * deg), clamp(lat2 * deg, -89.9, 89.9)])
  }
  return points
}

export function formatRangeLabel(ring: RangeRing) {
  if (ring.unit === 'mi') {
    const miles = Math.round(ring.radiusKm * 0.621371)
    return `${ring.name} · ${miles.toLocaleString()} mi`
  }
  return `${ring.name} · ${Math.round(ring.radiusKm).toLocaleString()} km`
}

export function zoneError(ring: Coordinate[]) {
  if (ring.length < 3 || ring.length > maxZonePoints) return `Use 3–${maxZonePoints} points.`
}

export function parseControlZones(value: unknown): ControlZone[] {
  if (!Array.isArray(value) || value.length > maxControlZones) {
    throw new Error('This project has invalid control zones.')
  }
  const ids = new Set<string>()
  return value.map((item: unknown): ControlZone => {
    if (!isRecord(item)) throw new Error('Invalid control zone.')
    const {
      id, name, ring, morphRing, fill, opacity, border, hatch, frontLine,
      start, length, morphDelay, morphDuration, source, asOf,
    } = item
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim() || name.length > zoneNameLimit
      || !Array.isArray(ring) || ring.length < 3 || ring.length > maxZonePoints || !ring.every(isCoordinate)
      || (morphRing !== undefined && (!Array.isArray(morphRing) || morphRing.length < 3 || morphRing.length > maxZonePoints || !morphRing.every(isCoordinate)))
      || !isColor(fill) || !numberIn(opacity, 0, 1) || !isColor(border)
      || typeof hatch !== 'string' || !Object.hasOwn(zoneHatches, hatch)
      || typeof frontLine !== 'string' || !Object.hasOwn(frontLineStyles, frontLine)
      || !intIn(length, 1, maxTimelineFrames)
      || !intIn(morphDelay, 0, maxTimelineFrames)
      || !intIn(morphDuration, 1, maxTimelineFrames)
      || typeof source !== 'string' || source.length > 120
      || typeof asOf !== 'string' || asOf.length > 24) {
      throw new Error('This project has an invalid control zone.')
    }
    ids.add(id)
    return {
      id,
      name: name.trim(),
      ring,
      morphRing,
      fill,
      opacity,
      border,
      hatch: hatch as ControlZone['hatch'],
      frontLine: frontLine as ControlZone['frontLine'],
      start: parseTrigger(start),
      length,
      morphDelay,
      morphDuration,
      source: source.trim(),
      asOf: asOf.trim(),
    }
  })
}

export function parseRangeRings(value: unknown): RangeRing[] {
  if (!Array.isArray(value) || value.length > maxRangeRings) {
    throw new Error('This project has invalid range rings.')
  }
  const ids = new Set<string>()
  return value.map((item: unknown): RangeRing => {
    if (!isRecord(item)) throw new Error('Invalid range ring.')
    const { id, name, center, radiusKm, unit, color, fillOpacity, sweep, showLabel, start, length } = item
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim() || name.length > rangeNameLimit
      || !isCoordinate(center)
      || !numberIn(radiusKm, rangeRadiusLimits.min, rangeRadiusLimits.max)
      || (unit !== 'km' && unit !== 'mi')
      || !isColor(color)
      || !numberIn(fillOpacity, 0, 0.5)
      || typeof sweep !== 'boolean'
      || typeof showLabel !== 'boolean'
      || !intIn(length, 1, maxTimelineFrames)) {
      throw new Error('This project has an invalid range ring.')
    }
    ids.add(id)
    return {
      id, name: name.trim(), center, radiusKm, unit, color, fillOpacity, sweep, showLabel,
      start: parseTrigger(start), length,
    }
  })
}

export function parseUnitSymbols(value: unknown): UnitSymbol[] {
  if (!Array.isArray(value) || value.length > maxUnitSymbols) {
    throw new Error('This project has invalid unit symbols.')
  }
  const ids = new Set<string>()
  return value.map((item: unknown): UnitSymbol => {
    if (!isRecord(item)) throw new Error('Invalid unit symbol.')
    const { id, name, position, symbol, affiliation, size, showLabel, start, length } = item
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim() || name.length > unitNameLimit
      || !isCoordinate(position)
      || typeof symbol !== 'string' || !Object.hasOwn(unitSymbolRegistry, symbol)
      || typeof affiliation !== 'string' || !Object.hasOwn(unitAffiliations, affiliation)
      || !intIn(size, unitSizeLimits.min, unitSizeLimits.max)
      || typeof showLabel !== 'boolean'
      || !intIn(length, 1, maxTimelineFrames)) {
      throw new Error('This project has an invalid unit symbol.')
    }
    ids.add(id)
    return {
      id,
      name: name.trim(),
      position,
      symbol: symbol as UnitSymbolKind,
      affiliation: affiliation as UnitAffiliation,
      size,
      showLabel,
      start: parseTrigger(start),
      length,
    }
  })
}

export function parseEditorial(value: unknown): EditorialSettings {
  if (value === undefined) return defaultEditorial
  if (!isRecord(value)
    || typeof value.neutralDefaults !== 'boolean'
    || typeof value.requireSourceInPack !== 'boolean'
    || typeof value.disclaimer !== 'string' || value.disclaimer.length > 240) {
    throw new Error('This project has invalid editorial settings.')
  }
  return {
    neutralDefaults: value.neutralDefaults,
    requireSourceInPack: value.requireSourceInPack,
    disclaimer: value.disclaimer.trim(),
  }
}
