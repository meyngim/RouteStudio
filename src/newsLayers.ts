import { parseTrigger, resolveTrigger, type Trigger } from './effects'
import { isCoordinate, wrapLongitude, type Coordinate } from './map/geography'
import type { Project } from './project'
import { fps, frameCount, legEasings, maxTimelineFrames, type LegTiming } from './timeline'

export const newsSidePresets = {
  hostile: { label: 'Red (Advance)', color: '#e04f4f', stroke: '#4a0d12' },
  friendly: { label: 'Blue (Friendly)', color: '#4a9eff', stroke: '#0c2340' },
  neutral: { label: 'Amber (Neutral)', color: '#f2b84b', stroke: '#3d2806' },
  slate: { label: 'Slate (Info)', color: '#94a3b8', stroke: '#1e293b' },
} as const

export const maxAttackArrows = 12
export const arrowNameLimit = 64
export const maxArrowPoints = 24
export const arrowWidthLimits = { min: 10, max: 48, step: 2 }

export type AttackArrow = {
  id: string
  name: string
  path: Coordinate[]
  color: string
  style: 'solid' | 'dashed'
  width: number
  taper: boolean
  start: Trigger
  drawLength: number
  holdLength: number
  easing: LegTiming['easing']
}

export const maxStrikeMarkers = 24
export const strikeNameLimit = 64
export const maxStrikePoints = 40
export const strikeSizeLimits = { min: 20, max: 96, step: 2 }
export const strikeIcons = {
  burst: 'Burst',
  crosshair: 'Crosshair',
  smoke: 'Smoke',
  none: 'Rings only',
} as const

export type StrikeMarker = {
  id: string
  name: string
  points: Coordinate[]
  color: string
  size: number
  rings: number
  icon: keyof typeof strikeIcons
  start: Trigger
  duration: number
  stagger: number
  linger: boolean
}

export const maxNewsOverlays = 8
export const overlayPositions = {
  'top-left': 'Top left',
  'top-right': 'Top right',
  'bottom-left': 'Bottom left',
  'bottom-right': 'Bottom right',
} as const
export type OverlayPosition = keyof typeof overlayPositions
export const overlayKinds = {
  lowerThird: 'Lower third',
  dateCounter: 'Date counter',
  legend: 'Legend',
  source: 'Source credit',
} as const
export type OverlayKind = keyof typeof overlayKinds
export type LegendShape = 'swatch' | 'arrow' | 'strike'
export type LegendEntry = { label: string, color: string, shape: LegendShape }

type OverlayBase = {
  id: string
  position: OverlayPosition
  accent: string
  start: Trigger
  length: number
  fade: boolean
}

export type NewsOverlay =
  | (OverlayBase & { kind: 'lowerThird', title: string, subtitle: string })
  | (OverlayBase & { kind: 'dateCounter', label: string, startDate: string, endDate: string })
  | (OverlayBase & { kind: 'legend', title: string, entries: LegendEntry[] })
  | (OverlayBase & { kind: 'source', text: string })

const fadeFrames = 10
const idPattern = /^[a-z0-9-]{1,80}$/i
const colorPattern = /^#[\da-f]{6}$/i
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isColor(value: unknown): value is string {
  return typeof value === 'string' && colorPattern.test(value)
}

function intIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !isoDatePattern.test(value)) return false
  const ms = Date.parse(value + 'T00:00:00Z')
  return Number.isFinite(ms)
}

export function arrowPathError(path: Coordinate[]) {
  if (path.length < 2 || path.length > maxArrowPoints) return 'Use 2–' + maxArrowPoints + ' points.'
  if (path.slice(1).some(([lon, lat], index) => lat === path[index][1] && wrapLongitude(lon - path[index][0]) === 0)) {
    return 'Place neighboring points in different locations.'
  }
}

export function arrowRange(project: Project, arrow: AttackArrow) {
  const start = resolveTrigger(project, arrow.start)
  if (start === undefined) return undefined
  const total = frameCount(project)
  const drawEnd = Math.min(total, start + arrow.drawLength)
  const end = Math.min(total, start + arrow.drawLength + arrow.holdLength)
  return { start, drawEnd, end }
}

export function strikeRange(project: Project, strike: StrikeMarker) {
  const start = resolveTrigger(project, strike.start)
  if (start === undefined) return undefined
  const total = frameCount(project)
  const span = strike.duration + Math.max(0, strike.points.length - 1) * strike.stagger
  const burstEnd = Math.min(total, start + span)
  return { start, burstEnd, end: strike.linger ? total : burstEnd }
}

export function overlayRange(project: Project, overlay: NewsOverlay) {
  const start = resolveTrigger(project, overlay.start)
  if (start === undefined) return undefined
  return { start, end: Math.min(frameCount(project), start + overlay.length) }
}

export function overlayFadeLength(length: number) {
  return Math.min(fadeFrames, Math.floor((length - 1) / 2))
}

export function overlayOpacity(frame: number, start: number, end: number, fade: boolean) {
  const ramp = fade ? overlayFadeLength(end - start) : 0
  return ramp ? Math.max(0, Math.min(1, (frame - start) / ramp, (end - 1 - frame) / ramp)) : 1
}

export function overlayLabel(overlay: NewsOverlay) {
  switch (overlay.kind) {
    case 'lowerThird': return overlay.title
    case 'dateCounter': return overlay.label || `${overlay.startDate} → ${overlay.endDate}`
    case 'legend': return overlay.title || 'Map legend'
    case 'source': return overlay.text
  }
}

export function createDefaultOverlay(kind: OverlayKind, startFrame: number, totalFrames: number): NewsOverlay {
  const length = Math.max(fps, totalFrames - startFrame)
  const id = 'ov-' + crypto.randomUUID()
  switch (kind) {
    case 'lowerThird':
      return {
        id, kind: 'lowerThird', position: 'bottom-left', accent: '#e04f4f',
        start: { kind: 'time', frame: startFrame }, length, fade: true,
        title: 'Developing situation', subtitle: 'Regional update',
      }
    case 'dateCounter':
      return {
        id, kind: 'dateCounter', position: 'top-right', accent: '#f2b84b',
        start: { kind: 'time', frame: startFrame }, length, fade: true,
        label: 'TIMELINE', startDate: '2025-01-01', endDate: '2025-01-15',
      }
    case 'legend':
      return {
        id, kind: 'legend', position: 'bottom-right', accent: '#91f3cb',
        start: { kind: 'time', frame: startFrame }, length, fade: true,
        title: 'Key', entries: [
          { label: 'Advance axis', color: '#e04f4f', shape: 'arrow' },
          { label: 'Reported strike', color: '#ff6b6b', shape: 'strike' },
        ],
      }
    case 'source':
      return {
        id, kind: 'source', position: 'bottom-left', accent: '#94a3b8',
        start: { kind: 'time', frame: startFrame }, length, fade: false,
        text: 'Source: Open-source reporting',
      }
  }
}

export function parseAttackArrows(value: unknown): AttackArrow[] {
  if (!Array.isArray(value) || value.length > maxAttackArrows) {
    throw new Error('This project has invalid attack arrows.')
  }
  const ids = new Set<string>()
  return value.map((item: unknown): AttackArrow => {
    if (!isRecord(item)) throw new Error('Invalid attack arrow.')
    const { id, name, path, color, style, width, taper, start, drawLength, holdLength, easing } = item
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim() || name.length > arrowNameLimit
      || !Array.isArray(path) || path.length > maxArrowPoints || !path.every(isCoordinate) || arrowPathError(path)
      || !isColor(color)
      || (style !== 'solid' && style !== 'dashed')
      || !intIn(width, arrowWidthLimits.min, arrowWidthLimits.max)
      || typeof taper !== 'boolean'
      || !intIn(drawLength, 1, maxTimelineFrames)
      || !intIn(holdLength, 0, maxTimelineFrames)
      || typeof easing !== 'string' || !Object.hasOwn(legEasings, easing)) {
      throw new Error('This project has an invalid attack arrow.')
    }
    ids.add(id)
    return {
      id, name: name.trim(), path, color, style, width, taper,
      start: parseTrigger(start), drawLength, holdLength, easing: easing as AttackArrow['easing'],
    }
  })
}

export function parseStrikeMarkers(value: unknown): StrikeMarker[] {
  if (!Array.isArray(value) || value.length > maxStrikeMarkers) {
    throw new Error('This project has invalid strike markers.')
  }
  const ids = new Set<string>()
  return value.map((item: unknown): StrikeMarker => {
    if (!isRecord(item)) throw new Error('Invalid strike marker.')
    const { id, name, points, color, size, rings, icon, start, duration, stagger, linger } = item
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim() || name.length > strikeNameLimit
      || !Array.isArray(points) || points.length < 1 || points.length > maxStrikePoints || !points.every(isCoordinate)
      || !isColor(color)
      || !intIn(size, strikeSizeLimits.min, strikeSizeLimits.max)
      || !intIn(rings, 1, 4)
      || typeof icon !== 'string' || !Object.hasOwn(strikeIcons, icon)
      || !intIn(duration, 6, 180)
      || !intIn(stagger, 0, 60)
      || typeof linger !== 'boolean') {
      throw new Error('This project has an invalid strike marker.')
    }
    ids.add(id)
    return {
      id, name: name.trim(), points, color, size, rings,
      icon: icon as StrikeMarker['icon'],
      start: parseTrigger(start), duration, stagger, linger,
    }
  })
}

function parseLegendEntry(item: unknown): LegendEntry {
  if (!isRecord(item)) throw new Error('Invalid legend entry.')
  const { label, color, shape } = item
  if (typeof label !== 'string' || !label.trim() || label.length > 48
    || !isColor(color)
    || (shape !== 'swatch' && shape !== 'arrow' && shape !== 'strike')) {
    throw new Error('This project has an invalid legend entry.')
  }
  return { label: label.trim(), color, shape }
}

export function parseNewsOverlays(value: unknown): NewsOverlay[] {
  if (!Array.isArray(value) || value.length > maxNewsOverlays) {
    throw new Error('This project has invalid broadcast overlays.')
  }
  const ids = new Set<string>()
  return value.map((item: unknown): NewsOverlay => {
    if (!isRecord(item)) throw new Error('Invalid broadcast overlay.')
    const { id, kind, position, accent, start, length, fade } = item
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id)
      || typeof kind !== 'string' || !Object.hasOwn(overlayKinds, kind)
      || typeof position !== 'string' || !Object.hasOwn(overlayPositions, position)
      || !isColor(accent)
      || !intIn(length, 1, maxTimelineFrames)
      || typeof fade !== 'boolean') {
      throw new Error('This project has an invalid broadcast overlay.')
    }
    ids.add(id)
    const base: OverlayBase = {
      id,
      position: position as OverlayPosition,
      accent,
      start: parseTrigger(start),
      length,
      fade,
    }
    if (kind === 'lowerThird') {
      const { title, subtitle } = item
      if (typeof title !== 'string' || !title.trim() || title.length > 80
        || typeof subtitle !== 'string' || subtitle.length > 120) {
        throw new Error('This project has an invalid lower-third overlay.')
      }
      return { ...base, kind: 'lowerThird', title: title.trim(), subtitle: subtitle.trim() }
    }
    if (kind === 'dateCounter') {
      const { label, startDate, endDate } = item
      if (typeof label !== 'string' || label.length > 40
        || !isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
        throw new Error('This project has an invalid date counter overlay.')
      }
      return { ...base, kind: 'dateCounter', label: label.trim(), startDate, endDate }
    }
    if (kind === 'legend') {
      const { title, entries } = item
      if (typeof title !== 'string' || title.length > 48
        || !Array.isArray(entries) || entries.length < 1 || entries.length > 6) {
        throw new Error('This project has an invalid legend overlay.')
      }
      return { ...base, kind: 'legend', title: title.trim(), entries: entries.map(parseLegendEntry) }
    }
    const { text } = item
    if (typeof text !== 'string' || !text.trim() || text.length > 120) {
      throw new Error('This project has an invalid source caption overlay.')
    }
    return { ...base, kind: 'source', text: text.trim() }
  })
}
