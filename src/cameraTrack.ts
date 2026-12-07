import type { Cue, LegTiming } from './timeline'

export const cameraPresets = {
  follow: 'Follow Route',
  zoom: 'Zoom to Location',
  hold: 'Hold on Location',
  orbit: 'Orbit Location',
  earth: 'Earth to City',
} as const

export type CameraPreset = keyof typeof cameraPresets
export type CameraPose = { target: number, distance: number, heading: number, pitch: number }
export type CameraKey = CameraPose & { frame: number, easing: LegTiming['easing'], cue?: string }
export type CameraShot = { id: string, preset: CameraPreset, keys: CameraKey[] }
export const maxCameraShots = 24
export const cameraDistance = { min: 300, max: 24_000 }

export function keyFrame(key: CameraKey, cues: readonly Cue[]) {
  return cues.find(cue => cue.id === key.cue)?.frame ?? key.frame
}

export function shotRange(shot: CameraShot, cues: readonly Cue[]) {
  return { start: keyFrame(shot.keys[0], cues), end: keyFrame(shot.keys.at(-1)!, cues) }
}

export function validCameraTrack(shots: readonly CameraShot[], cues: readonly Cue[], end: number) {
  if (shots.length > maxCameraShots) return false
  for (const shot of shots) {
    let previous = -1
    for (const key of shot.keys) {
      const frame = keyFrame(key, cues)
      if (frame <= previous || frame >= end || (key.cue && !cues.some(cue => cue.id === key.cue))) return false
      previous = frame
    }
  }
  const ranges = shots.map(shot => shotRange(shot, cues)).sort((a, b) => a.start - b.start)
  return ranges.every((range, index) => index === 0 || range.start >= ranges[index - 1].end)
}

export function detachRemovedCues(shots: CameraShot[], previous: readonly Cue[], next: readonly Cue[]) {
  return shots.map(shot => ({
    ...shot,
    keys: shot.keys.map(key => key.cue && !next.some(cue => cue.id === key.cue)
      ? { ...key, frame: keyFrame(key, previous), cue: undefined }
      : key),
  }))
}

export function easeProgress(t: number, easing: LegTiming['easing']) {
  switch (easing) {
    case 'in': return t ** 2
    case 'out': return 1 - (1 - t) ** 2
    case 'inOut': return t ** 2 * (3 - 2 * t)
    default: return t
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const wrapHeading = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

export function sampleCamera(shots: readonly CameraShot[], cues: readonly Cue[], frame: number): (CameraPose & { preset: CameraPreset }) | undefined {
  // A shot beginning at a shared boundary owns that frame.
  const shot = shots.find(shot => shotRange(shot, cues).start === frame)
    ?? shots.find(shot => {
      const range = shotRange(shot, cues)
      return frame > range.start && frame <= range.end
    })
  if (!shot) return undefined
  const right = shot.keys.findIndex(key => keyFrame(key, cues) >= frame)
  const to = shot.keys[right]
  const end = keyFrame(to, cues)
  if (right === 0 || frame === end) return { ...to, preset: shot.preset }
  const from = shot.keys[right - 1]
  const start = keyFrame(from, cues)
  const progress = easeProgress((frame - start) / (end - start), to.easing)
  return {
    preset: shot.preset,
    target: mix(from.target, to.target, progress),
    distance: from.distance * (to.distance / from.distance) ** progress,
    heading: wrapHeading(from.heading + wrapHeading(to.heading - from.heading) * progress),
    pitch: mix(from.pitch, to.pitch, progress),
  }
}

export function createCameraShot(id: string, preset: CameraPreset, start: number, end: number,
  opening: CameraPose, target: CameraPose, overview: CameraPose, cue?: string): CameraShot {
  if (preset === 'earth') {
    return { id, preset, keys: [
      { target: target.target, distance: cameraDistance.max, heading: 0, pitch: -Math.PI / 2, frame: start, easing: 'linear' },
      { ...target, frame: end, easing: 'inOut', cue },
    ] }
  }
  if (preset === 'orbit') {
    const oblique = { ...target, pitch: -Math.PI / 3 }
    return { id, preset, keys: [
      { ...oblique, heading: wrapHeading(target.heading - Math.PI / 3), frame: start, easing: 'linear' },
      { ...oblique, heading: wrapHeading(target.heading + Math.PI / 3), frame: end, easing: 'inOut', cue },
    ] }
  }
  const keys: CameraKey[] = [{ ...opening, frame: start, easing: 'inOut' }]
  if (preset === 'hold') keys[0] = { ...target, frame: start, easing: 'linear' }
  if (preset !== 'hold' && end - start > 1) {
    const middle = Math.max(start + 1, Math.min(end - 1, Math.round(mix(start, end, preset === 'follow' ? .45 : .2))))
    keys.push({ ...overview, frame: middle, easing: 'inOut' })
  }
  keys.push({ ...target, frame: end, easing: preset === 'hold' ? 'linear' : 'inOut', cue })
  return { id, preset, keys }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

export function parseCameraTrack(value: unknown, cues: readonly Cue[], end: number): CameraShot[] {
  if (value === undefined) return []
  const invalid = () => new Error('This project has invalid camera keyframes.')
  if (!Array.isArray(value) || value.length > maxCameraShots) throw invalid()
  const ids = new Set<string>()
  const shots = value.map((shot: unknown): CameraShot => {
    if (!record(shot) || typeof shot.id !== 'string' || !shot.id || shot.id.length > 60 || ids.has(shot.id)
      || typeof shot.preset !== 'string' || !Object.hasOwn(cameraPresets, shot.preset)
      || !Array.isArray(shot.keys) || shot.keys.length < 2 || shot.keys.length > 3) throw invalid()
    ids.add(shot.id)
    const keys = shot.keys.map((key: unknown): CameraKey => {
      if (!record(key) || !inRange(key.frame, 0, Number.MAX_SAFE_INTEGER) || !Number.isInteger(key.frame)
        || !inRange(key.target, 0, 1) || !inRange(key.distance, cameraDistance.min, cameraDistance.max)
        || !inRange(key.heading, -Math.PI, Math.PI) || !inRange(key.pitch, -Math.PI / 2, -.01)
        || (key.easing !== 'linear' && key.easing !== 'in' && key.easing !== 'out' && key.easing !== 'inOut')
        || (key.cue !== undefined && (typeof key.cue !== 'string' || !cues.some(cue => cue.id === key.cue)))) throw invalid()
      return { frame: key.frame, target: key.target, distance: key.distance, heading: key.heading,
        pitch: key.pitch, easing: key.easing, cue: key.cue }
    })
    return { id: shot.id, preset: shot.preset as CameraPreset, keys }
  })
  if (!validCameraTrack(shots, cues, end)) throw invalid()
  return shots
}
