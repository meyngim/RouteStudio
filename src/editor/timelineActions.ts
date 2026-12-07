import {
  createCameraShot, keyFrame, maxCameraShots, shotRange, validCameraTrack,
  type CameraPose, type CameraPreset,
} from '../cameraTrack'
import { resolveTrigger, type Trigger } from '../effects'
import type { Project } from '../project'
import { createTimeline, fps, frameCount, maxTimelineFrames, routeLegCount, routeTimeline, type Timeline } from '../timeline'

export type ClipTarget =
  | { kind: 'leg', index: number }
  | { kind: 'image' | 'motion' | 'annotation' | 'arrow' | 'strike' | 'overlay' | 'zone' | 'range' | 'unit' | 'country' | 'area' | 'pin', id: string }

export type ClipEdit = {
  target: ClipTarget
  start: number
  end: number
  mode: 'move' | 'trim-left' | 'trim-right'
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function getClipTrigger(project: Project, target: ClipTarget): Trigger | undefined {
  switch (target.kind) {
    case 'leg': return undefined
    case 'image': return project.images.find(item => item.id === target.id)?.start
    case 'motion': return project.illustrations.find(item => item.id === target.id)?.start
    case 'annotation': return project.annotations.find(item => item.id === target.id)?.start
    case 'arrow': return project.arrows.find(item => item.id === target.id)?.start
    case 'strike': return project.strikes.find(item => item.id === target.id)?.start
    case 'overlay': return project.overlays.find(item => item.id === target.id)?.start
    case 'zone': return project.zones.find(item => item.id === target.id)?.start
    case 'range': return project.rangeRings.find(item => item.id === target.id)?.start
    case 'unit': return project.units.find(item => item.id === target.id)?.start
    case 'country': return project.effects.countries[target.id]?.trigger
    case 'area': return project.land[target.id]?.trigger
    case 'pin': return project.effects.pins[target.id]?.trigger
  }
}

function computeNextTrigger(
  current: Trigger,
  newStart: number,
  timeline: Timeline | null,
  options?: { moveCueId?: string, unlinkTrigger?: boolean },
): { trigger: Trigger, nextTimeline?: Timeline, effectiveStart: number } | undefined {
  if (options?.moveCueId && current.kind === 'cue' && current.id === options.moveCueId) {
    if (!timeline) return undefined
    const clampedFrame = clamp(newStart, 0, timeline.end - 1)
    const cues = timeline.cues.map(cue => cue.id === current.id ? { ...cue, frame: clampedFrame } : cue)
    if (!validCameraTrack(timeline.shots, cues, timeline.end)) return undefined
    return { trigger: current, nextTimeline: { ...timeline, cues }, effectiveStart: clampedFrame }
  }
  if (current.kind === 'time' || options?.unlinkTrigger) {
    return { trigger: { kind: 'time', frame: newStart }, effectiveStart: newStart }
  }
  // If linked and neither moveCueId nor unlinkTrigger was requested, preserve trigger frame
  return { trigger: current, effectiveStart: newStart }
}

export function applyClipEdit(
  project: Project,
  edit: ClipEdit,
  options?: { moveCueId?: string, unlinkTrigger?: boolean },
): Project | undefined {
  const frames = frameCount(project)
  const { target } = edit
  const timeline = routeTimeline(project)

  if (target.kind === 'leg') {
    if (project.preset === 'reveal') return undefined
    const base = timeline ?? createTimeline(routeLegCount(project), frames)
    const leg = base.legs[target.index]
    if (!leg) return undefined
    const minDep = target.index > 0 ? base.legs[target.index - 1].arrival : 0
    const maxArr = target.index < base.legs.length - 1 ? base.legs[target.index + 1].departure : frames - 1
    let departure = leg.departure
    let arrival = leg.arrival
    if (edit.mode === 'move') {
      const span = Math.max(1, leg.arrival - leg.departure)
      departure = clamp(edit.start, minDep, Math.max(minDep, maxArr - span))
      arrival = clamp(departure + span, departure + 1, maxArr)
    } else if (edit.mode === 'trim-left') {
      departure = clamp(edit.start, minDep, arrival - 1)
    } else {
      arrival = clamp(edit.end, departure + 1, maxArr)
    }
    return {
      ...project,
      timeline: {
        ...base,
        legs: base.legs.map((item, idx) => idx === target.index ? { ...item, departure, arrival } : item),
      },
    }
  }

  const currentTrigger = getClipTrigger(project, target)
  if (!currentTrigger) return undefined
  const resolvedStart = resolveTrigger(project, currentTrigger) ?? 0
  const requestedStart = edit.mode === 'trim-right' ? resolvedStart : clamp(edit.start, 0, frames - 1)
  const triggerOutcome = edit.mode === 'trim-right'
    ? { trigger: currentTrigger, nextTimeline: undefined, effectiveStart: resolvedStart }
    : computeNextTrigger(currentTrigger, requestedStart, timeline, options)
  if (!triggerOutcome) return undefined
  const { trigger: nextTrigger, nextTimeline, effectiveStart } = triggerOutcome
  const baseProject = nextTimeline ? { ...project, timeline: nextTimeline } : project

  switch (target.kind) {
    case 'image':
      return {
        ...baseProject,
        images: project.images.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 1, maxTimelineFrames),
        }),
      }
    case 'annotation':
      return {
        ...baseProject,
        annotations: project.annotations.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 1, maxTimelineFrames),
        }),
      }
    case 'overlay':
      return {
        ...baseProject,
        overlays: project.overlays.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 1, maxTimelineFrames),
        }),
      }
    case 'zone':
      return {
        ...baseProject,
        zones: project.zones.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 1, maxTimelineFrames),
        }),
      }
    case 'range':
      return {
        ...baseProject,
        rangeRings: project.rangeRings.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 1, maxTimelineFrames),
        }),
      }
    case 'unit':
      return {
        ...baseProject,
        units: project.units.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 1, maxTimelineFrames),
        }),
      }
    case 'motion':
      return {
        ...baseProject,
        illustrations: project.illustrations.map(item => item.id !== target.id ? item : {
          ...item,
          start: nextTrigger,
          length: clamp(edit.end - effectiveStart, 2, maxTimelineFrames),
        }),
      }
    case 'arrow':
      return {
        ...baseProject,
        arrows: project.arrows.map(item => {
          if (item.id !== target.id) return item
          if (edit.mode === 'move') return { ...item, start: nextTrigger }
          const totalSpan = clamp(edit.end - effectiveStart, 1, maxTimelineFrames)
          if (edit.mode === 'trim-right') {
            if (totalSpan >= item.drawLength) {
              return { ...item, holdLength: clamp(totalSpan - item.drawLength, 0, maxTimelineFrames) }
            }
            return { ...item, drawLength: totalSpan, holdLength: 0 }
          }
          const drawLength = Math.min(item.drawLength, totalSpan)
          return { ...item, start: nextTrigger, drawLength, holdLength: clamp(totalSpan - drawLength, 0, maxTimelineFrames) }
        }),
      }
    case 'strike':
      return {
        ...baseProject,
        strikes: project.strikes.map(item => {
          if (item.id !== target.id) return item
          if (edit.mode === 'move') return { ...item, start: nextTrigger }
          const staggerSpan = Math.max(0, item.points.length - 1) * item.stagger
          const duration = clamp(edit.end - effectiveStart - staggerSpan, 6, 180)
          return { ...item, start: nextTrigger, duration }
        }),
      }
    case 'country': {
      const style = project.effects.countries[target.id]
      if (!style) return undefined
      return {
        ...baseProject,
        effects: { ...project.effects, countries: { ...project.effects.countries, [target.id]: { ...style, trigger: nextTrigger } } },
      }
    }
    case 'pin': {
      const style = project.effects.pins[target.id]
      if (!style) return undefined
      return {
        ...baseProject,
        effects: { ...project.effects, pins: { ...project.effects.pins, [target.id]: { ...style, trigger: nextTrigger } } },
      }
    }
    case 'area': {
      const style = project.land[target.id]
      if (!style) return undefined
      return {
        ...baseProject,
        land: { ...project.land, [target.id]: { ...style, trigger: nextTrigger } },
      }
    }
  }
}

export function retimeCameraKey(project: Project, shotId: string, keyIndex: number, frame: number): Timeline | undefined {
  const timeline = routeTimeline(project)
  if (!timeline) return undefined
  const nextFrame = clamp(Math.round(frame), 0, timeline.end - 1)
  const shots = timeline.shots.map(shot => {
    if (shot.id !== shotId || !shot.keys[keyIndex]) return shot
    const keys = shot.keys.map((key, idx) => {
      if (idx !== keyIndex) return key
      const stillLinked = key.cue && keyFrame(key, timeline.cues) === nextFrame
      return { ...key, frame: nextFrame, cue: stillLinked ? key.cue : undefined }
    })
    return { ...shot, keys }
  })
  if (!validCameraTrack(shots, timeline.cues, timeline.end)) return undefined
  return { ...timeline, shots }
}

export function addCameraShotAt(
  project: Project,
  frame: number,
  getPose: (f: number) => CameraPose | undefined,
  preset: CameraPreset = 'follow',
): { timeline: Timeline, shotId: string } | undefined {
  if (project.preset === 'reveal') return undefined
  const frames = frameCount(project)
  const timeline = routeTimeline(project) ?? createTimeline(routeLegCount(project), frames)
  if (timeline.shots.length >= maxCameraShots) return undefined

  const sorted = [...timeline.shots]
    .map(shot => shotRange(shot, timeline.cues))
    .sort((a, b) => a.start - b.start)
  const lastFrame = timeline.end - 1
  if (sorted.some(r => frame >= r.start && frame < r.end)) return undefined

  const prevEnd = sorted.filter(r => r.end <= frame).at(-1)?.end ?? 0
  const nextStart = sorted.find(r => r.start > frame)?.start ?? lastFrame
  if (nextStart - prevEnd < 2) return undefined

  const half = fps
  let start = clamp(frame - half, prevEnd, nextStart - 2)
  let end = clamp(frame + half, start + 2, nextStart)
  if (end - start < 2) {
    start = prevEnd
    end = Math.min(nextStart, prevEnd + 2)
  }

  const opening = getPose(start)
  const target = getPose(end)
  const overview = getPose(Math.round((start + end) / 2))
  if (!opening || !target || !overview) return undefined

  const shotId = 'shot-' + crypto.randomUUID()
  const shot = createCameraShot(shotId, preset, start, end, opening, target, overview)
  const shots = [...timeline.shots, shot]
  if (!validCameraTrack(shots, timeline.cues, timeline.end)) return undefined
  return { timeline: { ...timeline, shots }, shotId }
}

export function changeCameraShotPreset(
  project: Project,
  shotId: string,
  preset: CameraPreset,
  getPose: (f: number) => CameraPose | undefined,
): Timeline | undefined {
  const timeline = routeTimeline(project)
  if (!timeline) return undefined
  const current = timeline.shots.find(shot => shot.id === shotId)
  if (!current) return undefined
  const { start, end } = shotRange(current, timeline.cues)
  const opening = getPose(start)
  const target = getPose(end)
  const overview = getPose(Math.round((start + end) / 2))
  if (!opening || !target || !overview) return undefined

  const endCue = current.keys.at(-1)?.cue
  const rebuilt = createCameraShot(current.id, preset, start, end, opening, target, overview, endCue)
  const shots = timeline.shots.map(shot => shot.id === shotId ? rebuilt : shot)
  if (!validCameraTrack(shots, timeline.cues, timeline.end)) return undefined
  return { ...timeline, shots }
}
