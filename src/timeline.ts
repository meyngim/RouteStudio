import { easeProgress, parseCameraTrack, type CameraShot } from './cameraTrack'
import type { Project } from './project'

export const fps = 30
export const maxTimelineFrames = 60 * fps
export const maxCues = 100
export const cueNameLimit = 60

export const legEasings = {
  linear: 'Linear', in: 'Ease in', out: 'Ease out', inOut: 'Ease in-out',
} as const

export type LegTiming = {
  departure: number
  arrival: number
  easing: keyof typeof legEasings
}
export type Cue = { id: string, name: string, frame: number, locked: boolean }
export type Timeline = { legs: LegTiming[], end: number, cues: Cue[], shots: CameraShot[] }

export function routeLegCount(project: Pick<Project, 'preset' | 'stops'>) {
  return project.preset === 'journey' ? project.stops.length - 1 : 1
}

export function routeTimeline(project: Project) {
  return project.preset === 'reveal' ? null : project.timeline
}

export function frameCount(project: Project) {
  return routeTimeline(project)?.end ?? project.duration * fps
}

export function createTimeline(count: number, end: number, cues: Cue[] = []): Timeline {
  const arrival = end - fps
  const legs = Array.from({ length: count }, (_, index): LegTiming => ({
    departure: Math.round(arrival * index / count),
    arrival: Math.round(arrival * (index + 1) / count),
    easing: 'inOut',
  }))
  return { legs, end, cues, shots: [] }
}

export function resizeTimeline(timeline: Timeline, count: number): Timeline {
  if (timeline.legs.length === count) return timeline
  const legs = timeline.legs.slice(0, count)
  let end = timeline.end
  while (legs.length < count) {
    const departure = legs.at(-1)!.arrival
    const arrival = Math.min(maxTimelineFrames - 1, departure + fps)
    if (arrival <= departure) return { ...timeline, legs: createTimeline(count, end).legs }
    legs.push({ departure, arrival, easing: 'inOut' })
    end = Math.max(end, arrival + 1)
  }
  return { ...timeline, legs, end }
}

export function sampleTimeline(timeline: Timeline, frame: number) {
  const index = timeline.legs.findIndex(leg => frame < leg.arrival)
  if (index === -1) return { index: timeline.legs.length - 1, progress: 1, travel: 1 }
  const leg = timeline.legs[index]
  const fraction = Math.max(0, (frame - leg.departure) / (leg.arrival - leg.departure))
  const progress = easeProgress(fraction, leg.easing)
  return { index, progress, travel: (index + progress) / timeline.legs.length }
}

export const automaticTravelLeadIn = 0.16

export function automaticTravel(frame: number, totalFrames: number) {
  const fraction = Math.max(0, Math.min(1, (frame / totalFrames - automaticTravelLeadIn) / 0.57))
  return fraction * fraction * (3 - 2 * fraction)
}

export function timecode(frame: number) {
  return [Math.floor(frame / (60 * fps)), Math.floor(frame / fps) % 60, frame % fps]
    .map(part => String(part).padStart(2, '0')).join(':')
}

export function parseTimecode(text: string) {
  const match = /^(\d{1,2}):([0-5]\d):([0-2]\d)$/.exec(text.trim())
  if (!match) return undefined
  const [, minutes, seconds, frames] = match
  return (Number(minutes) * 60 + Number(seconds)) * fps + Number(frames)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFrame(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

export function parseTimeline(value: unknown, count?: number): Timeline | null {
  if (value === null) return null
  if (!isRecord(value) || !isFrame(value.end, 2, maxTimelineFrames)
    || !Array.isArray(value.legs) || value.legs.length < 1 || value.legs.length > 4
    || (count !== undefined && value.legs.length !== count)
    || !Array.isArray(value.cues) || value.cues.length > maxCues) {
    throw new Error('This project has invalid timeline settings.')
  }
  const end = value.end
  let previousArrival = 0
  const legs = value.legs.map((leg: unknown): LegTiming => {
    if (!isRecord(leg) || !isFrame(leg.departure, previousArrival, end - 2)
      || !isFrame(leg.arrival, leg.departure + 1, end - 1)
      || typeof leg.easing !== 'string' || !Object.hasOwn(legEasings, leg.easing)) {
      throw new Error('This project has invalid route timing.')
    }
    previousArrival = leg.arrival
    return { departure: leg.departure, arrival: leg.arrival, easing: leg.easing as LegTiming['easing'] }
  })
  const ids = new Set<string>()
  const cues = value.cues.map((cue: unknown): Cue => {
    if (!isRecord(cue) || typeof cue.id !== 'string' || !cue.id || cue.id.length > 60 || ids.has(cue.id)
      || typeof cue.name !== 'string' || !cue.name.trim() || cue.name.length > cueNameLimit
      || !isFrame(cue.frame, 0, end - 1) || typeof cue.locked !== 'boolean') {
      throw new Error('This project has invalid timeline cues.')
    }
    ids.add(cue.id)
    return { id: cue.id, name: cue.name, frame: cue.frame, locked: cue.locked }
  })
  return { legs, end, cues, shots: parseCameraTrack(value.shots, cues, end) }
}
