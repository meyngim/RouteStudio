import { isEmbeddedImage } from './artwork'
import { activeStops, type Project } from './project'
import { automaticTravel, fps, frameCount, maxTimelineFrames, routeTimeline } from './timeline'

export const countryEffects = {
  static: 'Static fill', fade: 'Fade in', outline: 'Outline then fill', pulse: 'Emphasis pulse',
} as const
export const pinEffects = { static: 'Static pin', drop: 'Drop pin', pulse: 'Pulse ring' } as const
export const countryPalettes = {
  amber: { name: 'Amber', fill: '#ffc681', border: '#ffc681' },
  jade: { name: 'Jade', fill: '#52b895', border: '#91f3cb' },
  ocean: { name: 'Ocean', fill: '#459ada', border: '#9ed4ff' },
  coral: { name: 'Coral', fill: '#d85d60', border: '#ff9e96' },
} as const

export type Trigger = { kind: 'time', frame: number } | { kind: 'arrival' | 'cue', id: string }
export type CountryStyle = {
  effect: keyof typeof countryEffects
  fill: string
  opacity: number
  border: string
  width: number
  duration: number
  trigger: Trigger
}
export type PinStyle = {
  effect: keyof typeof pinEffects
  color: string
  size: number
  duration: number
  trigger: Trigger
  callout: boolean
  image?: string
}
export type MapEffects = { countries: Record<string, CountryStyle>, pins: Record<string, PinStyle> }

export const maxStyledCountries = 16
export const countryWidths = [1, 2, 3, 4, 6, 8] as const
export const pinSizeLimits = { min: 10, max: 120 }

export function defaultPinStyle(id: string): PinStyle {
  return { effect: 'static', color: '#91f3cb', size: 20, duration: fps, trigger: { kind: 'arrival', id }, callout: true }
}

export function resolveTrigger(project: Project, trigger: Trigger): number | undefined {
  const count = frameCount(project)
  const timeline = routeTimeline(project)
  switch (trigger.kind) {
    case 'time': return trigger.frame < count ? trigger.frame : undefined
    case 'cue': return timeline?.cues.find(cue => cue.id === trigger.id)?.frame
    case 'arrival': {
      const stops = activeStops(project)
      const index = stops.findIndex(stop => stop.id === trigger.id)
      if (index < 0) return undefined
      if (index === 0) return 0
      if (timeline) return timeline.legs[index - 1]?.arrival
      const target = index / (stops.length - 1)
      let start = 0
      let end = count - 1
      while (start < end) {
        const middle = Math.floor((start + end) / 2)
        if (automaticTravel(middle, count) >= target) end = middle
        else start = middle + 1
      }
      return start
    }
  }
}

function progress(project: Project, frame: number, trigger: Trigger, duration: number) {
  const start = resolveTrigger(project, trigger)
  return start === undefined || frame < start ? null : Math.min(1, (frame - start) / duration)
}

export function countryAppearance(project: Project, frame: number, style: CountryStyle) {
  const t = progress(project, frame, style.trigger, style.duration)
  let fill = 0
  let border = 0
  if (t !== null) {
    switch (style.effect) {
      case 'static': fill = style.opacity; border = 1; break
      case 'fade': fill = style.opacity * t; border = t; break
      case 'outline': border = Math.min(1, t * 2); fill = style.opacity * Math.max(0, t * 2 - 1); break
      case 'pulse': {
        const emphasis = Math.sin(t * Math.PI) ** 2
        fill = (style.opacity + style.opacity * (1 - style.opacity) * emphasis) * Math.min(1, t * 9)
        border = Math.min(1, t * 9)
        break
      }
    }
  }
  return { fill, border }
}

export function pinProgress(project: Project, frame: number, style: PinStyle) {
  return progress(project, frame, style.trigger, style.duration)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function range(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function color(value: unknown): value is string {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
}

function option<T extends string>(value: unknown, options: Record<T, string>): value is T {
  return typeof value === 'string' && Object.hasOwn(options, value)
}

export function parseTrigger(value: unknown): Trigger {
  if (record(value)) {
    if (value.kind === 'time' && range(value.frame, 0, maxTimelineFrames - 1) && Number.isInteger(value.frame)) {
      return { kind: 'time', frame: value.frame }
    }
    if ((value.kind === 'arrival' || value.kind === 'cue') && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100) {
      return { kind: value.kind, id: value.id }
    }
  }
  throw new Error('This project has an invalid graphics trigger.')
}

export function parseEffects(value: unknown, stopIds: Set<string>): MapEffects {
  if (!record(value) || !record(value.countries) || !record(value.pins)
    || Object.keys(value.countries).length > maxStyledCountries || Object.keys(value.pins).length > stopIds.size) {
    throw new Error('This project has invalid map effects.')
  }
  const countries = Object.entries(value.countries).map(([code, style]): [string, CountryStyle] => {
    if (!/^[A-Z0-9]{3}$/.test(code) || !record(style) || !option(style.effect, countryEffects)
      || !color(style.fill) || !color(style.border) || !range(style.opacity, 0, 1) || !range(style.width, 1, 8)
      || !countryWidths.some(width => width === style.width)
      || !range(style.duration, 1, maxTimelineFrames) || !Number.isInteger(style.duration)) {
      throw new Error('This project has an invalid country style.')
    }
    return [code, { effect: style.effect, fill: style.fill, border: style.border, opacity: style.opacity,
      width: style.width, duration: style.duration, trigger: parseTrigger(style.trigger) }]
  })
  const pins = Object.entries(value.pins).map(([id, style]): [string, PinStyle] => {
    if (!stopIds.has(id) || !record(style) || !option(style.effect, pinEffects) || !color(style.color)
      || !range(style.size, pinSizeLimits.min, pinSizeLimits.max) || !Number.isInteger(style.size)
      || !range(style.duration, 1, maxTimelineFrames) || !Number.isInteger(style.duration)
      || typeof style.callout !== 'boolean' || (style.image !== undefined && !isEmbeddedImage(style.image))) {
      throw new Error('This project has an invalid pin style.')
    }
    return [id, { effect: style.effect, color: style.color, size: style.size, duration: style.duration,
      trigger: parseTrigger(style.trigger), callout: style.callout, image: style.image }]
  })
  return { countries: Object.fromEntries(countries), pins: Object.fromEntries(pins) }
}
