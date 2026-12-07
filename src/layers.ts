import { isEmbeddedImage, maxTotalImageData } from './artwork'
import { parseTrigger, resolveTrigger, type Trigger } from './effects'
import type { City, Project } from './project'
import { frameCount, maxTimelineFrames } from './timeline'

export const linePatterns = { solid: 'Solid', dashed: 'Dashed', dotted: 'Dotted' } as const
export const lineEffects = { draw: 'Draw on', moving: 'Moving dashes', glow: 'Glow pulse' } as const
export type LineStyle = {
  color: string
  width: number
  opacity: number
  pattern: keyof typeof linePatterns
  effect: keyof typeof lineEffects
  arrow: boolean
  window?: { start: number, end: number }
}
export type RouteStyles = { global?: LineStyle, legs: { from: string, to: string, style: LineStyle }[] }
export const defaultLine: LineStyle = { color: '#8ff4cc', width: 4.7, opacity: 1, pattern: 'solid', effect: 'draw', arrow: false }

export const imageTransitions = { none: 'None', fade: 'Fade', slide: 'Slide' } as const
export type ImageLayer = {
  id: string
  name: string
  data: string
  stop?: string
  x: number
  y: number
  width: number
  opacity: number
  start: Trigger
  length: number
  enter: keyof typeof imageTransitions
  exit: keyof typeof imageTransitions
}
export const maxImages = 8
export const maxProjectBytes = 2_500_000
export const imageTransitionFrames = 12

export function imageRange(project: Project, image: ImageLayer) {
  const start = resolveTrigger(project, image.start)
  if (start === undefined) return
  return { start, end: Math.min(frameCount(project), start + image.length) }
}

export function setLegStyle(routes: RouteStyles, from: string, to: string, style?: LineStyle): RouteStyles {
  const legs = routes.legs.filter(leg => leg.from !== from || leg.to !== to)
  return { ...routes, legs: style ? [...legs, { from, to, style }] : legs }
}

export function routeStylesForStops(route: RouteStyles, stops: City[]) {
  const ids = new Set(stops.map(city => city.id))
  return { ...route, legs: route.legs.filter(({ from, to }) => ids.has(from) && ids.has(to)) }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function range(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function frame(value: unknown, min: number, max: number): value is number {
  return range(value, min, max) && Number.isInteger(value)
}

function option<T extends string>(value: unknown, options: Record<T, string>): value is T {
  return typeof value === 'string' && Object.hasOwn(options, value)
}

function parseLine(style: unknown): LineStyle {
  if (!record(style) || typeof style.color !== 'string' || !/^#[\da-f]{6}$/i.test(style.color)
    || !range(style.width, 1, 24) || !range(style.opacity, 0, 1) || !option(style.pattern, linePatterns)
    || !option(style.effect, lineEffects) || typeof style.arrow !== 'boolean') {
    throw new Error('This project has an invalid route line style.')
  }
  let window: LineStyle['window']
  if (style.window !== undefined) {
    if (!record(style.window) || !frame(style.window.start, 0, maxTimelineFrames - 1)
      || !frame(style.window.end, style.window.start + 1, maxTimelineFrames)) {
      throw new Error('This project has invalid route effect timing.')
    }
    window = { start: style.window.start, end: style.window.end }
  }
  return { color: style.color, width: style.width, opacity: style.opacity, pattern: style.pattern,
    effect: style.effect, arrow: style.arrow, window }
}

export function parseRouteStyles(value: unknown, stops: Set<string>): RouteStyles {
  if (!record(value) || !Array.isArray(value.legs) || value.legs.length > stops.size * (stops.size - 1)) {
    throw new Error('This project has invalid route style settings.')
  }
  const seen = new Set<string>()
  const legs = value.legs.map((item: unknown) => {
    if (!record(item) || typeof item.from !== 'string' || typeof item.to !== 'string' || item.from === item.to
      || !stops.has(item.from) || !stops.has(item.to)) throw new Error('This project has an invalid route leg style.')
    const key = JSON.stringify([item.from, item.to])
    if (seen.has(key)) throw new Error('This project contains more than one style for a route leg.')
    seen.add(key)
    return { from: item.from, to: item.to, style: parseLine(item.style) }
  })
  return { global: value.global === undefined ? undefined : parseLine(value.global), legs }
}

export function parseImageLayers(value: unknown, stops: Set<string>): ImageLayer[] {
  if (!Array.isArray(value) || value.length > maxImages) throw new Error('This project has invalid image layers.')
  const ids = new Set<string>()
  let total = 0
  return value.map((image: unknown) => {
    if (!record(image) || typeof image.id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(image.id) || ids.has(image.id)
      || typeof image.name !== 'string' || !image.name.trim() || image.name.length > 80
      || !isEmbeddedImage(image.data)
      || (image.stop !== undefined && (typeof image.stop !== 'string' || !stops.has(image.stop)))
      || !range(image.x, -100, 100) || !range(image.y, -100, 100) || !range(image.width, 5, 100)
      || !range(image.opacity, 0, 1) || !frame(image.length, 1, maxTimelineFrames)
      || !option(image.enter, imageTransitions) || !option(image.exit, imageTransitions)) {
      throw new Error('This project has an invalid image layer.')
    }
    ids.add(image.id)
    total += image.data.length
    if (total > maxTotalImageData) throw new Error('The embedded images exceed this project’s storage limit.')
    return { id: image.id, name: image.name, data: image.data, stop: image.stop, x: image.x, y: image.y,
      width: image.width, opacity: image.opacity, start: parseTrigger(image.start), length: image.length,
      enter: image.enter, exit: image.exit }
  })
}
