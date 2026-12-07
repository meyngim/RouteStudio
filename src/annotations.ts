import { parseTrigger, resolveTrigger, type Trigger } from './effects'
import { isCoordinate, type Coordinate } from './map/geography'
import type { Project } from './project'
import { frameCount, maxTimelineFrames } from './timeline'

export const maxAnnotations = 8
export const annotationTextLimit = 140
export const annotationSize = { min: 22, max: 54, step: 2 }
const fadeFrames = 10

export type Annotation = {
  id: string
  text: string
  anchor: Coordinate
  size: number
  color: string
  fade: boolean
  start: Trigger
  length: number
}

export function annotationRange(project: Project, annotation: Annotation) {
  const start = resolveTrigger(project, annotation.start)
  if (start === undefined) return
  return { start, end: Math.min(frameCount(project), start + annotation.length) }
}

export function annotationFadeLength(length: number) {
  return Math.min(fadeFrames, Math.floor((length - 1) / 2))
}

export function annotationOpacity(frame: number, start: number, end: number, fade: boolean) {
  const ramp = fade ? annotationFadeLength(end - start) : 0
  return ramp ? Math.min(1, (frame - start) / ramp, (end - 1 - frame) / ramp) : 1
}

export function normalizeAnnotationText(text: string) {
  return text.replace(/\s+/g, ' ').trim()
}

export function parseAnnotations(value: unknown): Annotation[] {
  if (!Array.isArray(value) || value.length > maxAnnotations) throw new Error('This project has invalid text annotations.')
  const ids = new Set<string>()
  return value.map((item: unknown): Annotation => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error('Invalid text annotation.')
    const { id, text, anchor, size, color, start, length, fade } = item as Record<string, unknown>
    if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(id) || ids.has(id)
      || typeof text !== 'string' || !text.trim() || text.length > annotationTextLimit || !isCoordinate(anchor)
      || typeof size !== 'number' || !Number.isInteger(size) || size < annotationSize.min || size > annotationSize.max
      || typeof color !== 'string' || !/^#[\da-f]{6}$/i.test(color) || typeof fade !== 'boolean'
      || typeof length !== 'number' || !Number.isInteger(length) || length < 1 || length > maxTimelineFrames) {
      throw new Error('This project has an invalid text annotation.')
    }
    ids.add(id)
    return { id, text: normalizeAnnotationText(text), anchor, size, color, fade, start: parseTrigger(start), length }
  })
}
