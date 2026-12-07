import { parseTrigger, resolveTrigger, type Trigger } from './effects'
import { isEmbeddedImage } from './artwork'
import { isCoordinate, wrapLongitude, type Coordinate } from './map/geography'
import type { Project } from './project'
import { frameCount, legEasings, maxTimelineFrames, type LegTiming } from './timeline'

export const illustrationArt = { plane: 'Airplane', car: 'Car', ship: 'Ship', arrow: 'Arrow' } as const
export const maxIllustrations = 6
export const maxPathPoints = 48
export const pathNameLimit = 60
export const illustrationSize = { min: 1, max: 25, step: 0.5 }

export type Illustration = {
  id: string
  name: string
  path: Coordinate[]
  art: keyof typeof illustrationArt
  image?: string
  size: number
  endSize: number
  heading: 'path' | 'fixed'
  rotation: number
  start: Trigger
  length: number
  easing: LegTiming['easing']
}

export function illustrationRange(project: Project, layer: Illustration) {
  const start = resolveTrigger(project, layer.start)
  if (start === undefined) return
  return { start, end: Math.min(frameCount(project), start + layer.length) }
}

export function pathError(path: Coordinate[]) {
  if (path.length < 2 || path.length > maxPathPoints) return 'Use 2–' + maxPathPoints + ' points.'
  if (path.slice(1).some(([lon, lat], index) => lat === path[index][1] && wrapLongitude(lon - path[index][0]) === 0)) {
    return 'Place neighboring points in different locations.'
  }
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

export function parseIllustrations(value: unknown): Illustration[] {
  if (!Array.isArray(value) || value.length > maxIllustrations) throw new Error('This project has invalid motion layers.')
  const ids = new Set<string>()
  return value.map((item: unknown): Illustration => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error('Invalid motion layer.')
    const { id, name, path, art, image, size, endSize, heading, rotation, start, length, easing } = item as Record<string, unknown>
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(id) || ids.has(id)
      || typeof name !== 'string' || !name.trim() || name.length > pathNameLimit
      || !Array.isArray(path) || path.length > maxPathPoints || !path.every(isCoordinate) || pathError(path)
      || typeof art !== 'string' || !Object.hasOwn(illustrationArt, art) || (image !== undefined && !isEmbeddedImage(image))
      || !numberIn(size, illustrationSize.min, illustrationSize.max) || !numberIn(endSize, illustrationSize.min, illustrationSize.max)
      || (heading !== 'path' && heading !== 'fixed') || !numberIn(rotation, -180, 180)
      || !numberIn(length, 2, maxTimelineFrames) || !Number.isInteger(length)
      || typeof easing !== 'string' || !Object.hasOwn(legEasings, easing)) {
      throw new Error('This project has an invalid motion layer.')
    }
    ids.add(id)
    return { id, name: name.trim(), path, art: art as Illustration['art'], image, size, endSize, heading, rotation,
      start: parseTrigger(start), length, easing: easing as Illustration['easing'] }
  })
}
