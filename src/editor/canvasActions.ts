import { annotationRange } from '../annotations'
import {
  cameraDistance, createCameraShot, keyFrame, maxCameraShots, shotRange, validCameraTrack,
  type CameraKey, type CameraPose, type CameraShot,
} from '../cameraTrack'
import { maxIllustrations, pathError } from '../illustrations'
import { outlineError } from '../land'
import { imageRange, maxImages } from '../layers'
import { wrapLongitude, type Coordinate, type MapProjection } from '../map/geography'
import { imagePlacement, type ImageAssets } from '../map/images'
import {
  arrowPathError, arrowRange, maxAttackArrows, maxNewsOverlays, maxStrikeMarkers, strikeRange,
} from '../newsLayers'
import {
  maxControlZones, maxRangeRings, maxUnitSymbols, rangeRingRange, unitRange, zoneError, zoneRange,
} from '../newsPack2'
import { activeStops, type Project } from '../project'
import { legWaypoints, waypointError } from '../routePaths'
import { createTimeline, fps, frameCount, routeLegCount, routeTimeline, type Timeline } from '../timeline'
import type { Selection } from './state/selection'

export type CanvasHandle =
  | { kind: 'image', id: string, x: number, y: number, width: number, height: number, label: string }
  | { kind: 'annotation', id: string, x: number, y: number, label: string }
  | { kind: 'stop', id: string, x: number, y: number, label: string, draggable: boolean }
  | { kind: 'waypoint', from: string, to: string, legIndex: number, pointIndex: number, x: number, y: number, label: string }
  | { kind: 'arrow', id: string, pointIndex: number, x: number, y: number, label: string }
  | { kind: 'strike', id: string, pointIndex: number, x: number, y: number, label: string }
  | { kind: 'zone', id: string, pointIndex: number, x: number, y: number, label: string }
  | { kind: 'range', id: string, x: number, y: number, label: string }
  | { kind: 'unit', id: string, x: number, y: number, label: string }
  | { kind: 'area', id: string, pointIndex: number, x: number, y: number, label: string }

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function wrapHeading(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle))
}

export function clampCameraPose(pose: CameraPose): CameraPose {
  return {
    target: clamp(pose.target, 0, 1),
    distance: clamp(pose.distance, cameraDistance.min, cameraDistance.max),
    heading: clamp(wrapHeading(pose.heading), -Math.PI, Math.PI),
    pitch: clamp(pose.pitch, -Math.PI / 2, -0.01),
  }
}

export function collectCanvasHandles(
  project: Project,
  frame: number,
  width: number,
  height: number,
  projectGround: MapProjection,
  images: ImageAssets,
): CanvasHandle[] {
  const handles: CanvasHandle[] = []
  const stops = activeStops(project)
  const stopPoints = new Map<string, { x: number, y: number } | undefined>()
  for (const city of stops) {
    stopPoints.set(city.id, projectGround(city.longitude, city.latitude))
  }

  // 1. Image overlays (topmost first = reverse array order)
  for (let i = project.images.length - 1; i >= 0; i -= 1) {
    const layer = project.images[i]
    const range = imageRange(project, layer)
    const image = images.get(layer.data)
    if (!image || !range || frame < range.start || frame >= range.end) continue
    const placement = imagePlacement(layer, image, width, height, layer.stop ? stopPoints.get(layer.stop) : undefined)
    if (!placement) continue
    handles.push({
      kind: 'image',
      id: layer.id,
      x: placement.x,
      y: placement.y,
      width: placement.width,
      height: placement.height,
      label: layer.name,
    })
  }

  // 2. Text annotations & unit symbols
  for (let i = project.units.length - 1; i >= 0; i -= 1) {
    const unit = project.units[i]
    const range = unitRange(project, unit)
    if (!range || frame < range.start || frame >= range.end) continue
    const pt = projectGround(unit.position[0], unit.position[1])
    if (!pt) continue
    handles.push({ kind: 'unit', id: unit.id, x: pt.x, y: pt.y, label: unit.name })
  }
  for (let i = project.annotations.length - 1; i >= 0; i -= 1) {
    const layer = project.annotations[i]
    const range = annotationRange(project, layer)
    if (!range || frame < range.start || frame >= range.end) continue
    const pt = projectGround(layer.anchor[0], layer.anchor[1])
    if (!pt) continue
    handles.push({ kind: 'annotation', id: layer.id, x: pt.x, y: pt.y, label: layer.text })
  }

  // 3. Strike marker points
  for (let i = project.strikes.length - 1; i >= 0; i -= 1) {
    const strike = project.strikes[i]
    const range = strikeRange(project, strike)
    if (!range || frame < range.start || frame >= range.end) continue
    strike.points.forEach(([lon, lat], pointIndex) => {
      const pt = projectGround(lon, lat)
      if (!pt) return
      handles.push({ kind: 'strike', id: strike.id, pointIndex, x: pt.x, y: pt.y, label: strike.name })
    })
  }

  // 4. Advance arrow vertices & range centers
  for (let i = project.arrows.length - 1; i >= 0; i -= 1) {
    const arrow = project.arrows[i]
    const range = arrowRange(project, arrow)
    if (!range || frame < range.start || frame >= range.end) continue
    arrow.path.forEach(([lon, lat], pointIndex) => {
      const pt = projectGround(lon, lat)
      if (!pt) return
      handles.push({ kind: 'arrow', id: arrow.id, pointIndex, x: pt.x, y: pt.y, label: arrow.name })
    })
  }
  for (let i = project.rangeRings.length - 1; i >= 0; i -= 1) {
    const ring = project.rangeRings[i]
    const range = rangeRingRange(project, ring)
    if (!range || frame < range.start || frame >= range.end) continue
    const pt = projectGround(ring.center[0], ring.center[1])
    if (!pt) continue
    handles.push({ kind: 'range', id: ring.id, x: pt.x, y: pt.y, label: ring.name })
  }

  // 5. Route stops / pins
  for (const city of stops) {
    const pt = stopPoints.get(city.id)
    if (!pt) continue
    handles.push({
      kind: 'stop',
      id: city.id,
      x: pt.x,
      y: pt.y,
      label: city.name,
      draggable: Boolean(city.custom),
    })
  }

  // 6. Route leg waypoints
  if (project.preset !== 'reveal') {
    for (let legIndex = 0; legIndex < stops.length - 1; legIndex += 1) {
      const from = stops[legIndex]
      const to = stops[legIndex + 1]
      const waypoints = legWaypoints(project.routePaths, from.id, to.id)
      if (!waypoints) continue
      waypoints.forEach(([lon, lat], pointIndex) => {
        const pt = projectGround(lon, lat)
        if (!pt) return
        handles.push({
          kind: 'waypoint',
          from: from.id,
          to: to.id,
          legIndex,
          pointIndex,
          x: pt.x,
          y: pt.y,
          label: `${from.name} → ${to.name} waypoint ${pointIndex + 1}`,
        })
      })
    }
  }

  // 7. Custom raised-land area vertices & control zone vertices
  for (const zone of project.zones) {
    const range = zoneRange(project, zone)
    if (!range || frame < range.start || frame >= range.end) continue
    zone.ring.forEach(([lon, lat], pointIndex) => {
      const pt = projectGround(lon, lat)
      if (!pt) return
      handles.push({ kind: 'zone', id: zone.id, pointIndex, x: pt.x, y: pt.y, label: zone.name })
    })
  }
  for (const [id, style] of Object.entries(project.land)) {
    if (!style.outline) continue
    style.outline.ring.forEach(([lon, lat], pointIndex) => {
      const pt = projectGround(lon, lat)
      if (!pt) return
      handles.push({
        kind: 'area',
        id,
        pointIndex,
        x: pt.x,
        y: pt.y,
        label: style.outline!.name,
      })
    })
  }

  return handles
}

export function hitTestCanvas(handles: readonly CanvasHandle[], stageX: number, stageY: number, radius = 18): CanvasHandle | undefined {
  for (const handle of handles) {
    if (handle.kind === 'image') {
      if (stageX >= handle.x && stageX <= handle.x + handle.width
        && stageY >= handle.y && stageY <= handle.y + handle.height) {
        return handle
      }
      continue
    }
    if (Math.hypot(stageX - handle.x, stageY - handle.y) <= radius) {
      return handle
    }
  }
  return undefined
}

export function handleToSelection(handle: CanvasHandle): NonNullable<Selection> {
  if (handle.kind === 'waypoint') return { kind: 'leg', id: String(handle.legIndex) }
  return { kind: handle.kind, id: handle.id }
}

export function isHandleDraggable(handle: CanvasHandle) {
  return handle.kind !== 'stop' || handle.draggable
}

export function applyCanvasMove(
  project: Project,
  handle: CanvasHandle,
  nextCoord: Coordinate | undefined,
  deltaPct: { dx: number, dy: number },
): Project | undefined {
  if (handle.kind === 'image') {
    return {
      ...project,
      images: project.images.map(layer => layer.id !== handle.id ? layer : {
        ...layer,
        x: Math.round(clamp(layer.x + deltaPct.dx, -100, 100) * 10) / 10,
        y: Math.round(clamp(layer.y + deltaPct.dy, -100, 100) * 10) / 10,
      }),
    }
  }
  if (!nextCoord) return undefined
  const roundedCoord: Coordinate = [
    Number(clamp(wrapLongitude(nextCoord[0]), -180, 180).toFixed(5)),
    Number(clamp(nextCoord[1], -89.9, 89.9).toFixed(5)),
  ]

  switch (handle.kind) {
    case 'annotation':
      return {
        ...project,
        annotations: project.annotations.map(item => item.id === handle.id ? { ...item, anchor: roundedCoord } : item),
      }
    case 'stop':
      if (!handle.draggable) return undefined
      return {
        ...project,
        stops: project.stops.map(city => city.id === handle.id && city.custom
          ? { ...city, longitude: roundedCoord[0], latitude: roundedCoord[1] }
          : city),
      }
    case 'waypoint': {
      const targetPath = project.routePaths.find(path => path.from === handle.from && path.to === handle.to)
      if (!targetPath || !targetPath.waypoints[handle.pointIndex]) return undefined
      const waypoints = targetPath.waypoints.map((pt, idx) => idx === handle.pointIndex ? roundedCoord : pt)
      if (waypointError(waypoints)) return undefined
      return {
        ...project,
        routePaths: project.routePaths.map(path =>
          path.from === handle.from && path.to === handle.to ? { ...path, waypoints } : path),
      }
    }
    case 'arrow': {
      const target = project.arrows.find(item => item.id === handle.id)
      if (!target || !target.path[handle.pointIndex]) return undefined
      const path = target.path.map((pt, idx) => idx === handle.pointIndex ? roundedCoord : pt)
      if (arrowPathError(path)) return undefined
      return {
        ...project,
        arrows: project.arrows.map(item => item.id === handle.id ? { ...item, path } : item),
      }
    }
    case 'strike':
      return {
        ...project,
        strikes: project.strikes.map(item => item.id !== handle.id ? item : {
          ...item,
          points: item.points.map((pt, idx) => idx === handle.pointIndex ? roundedCoord : pt),
        }),
      }
    case 'zone': {
      const target = project.zones.find(item => item.id === handle.id)
      if (!target || !target.ring[handle.pointIndex]) return undefined
      const ring = target.ring.map((pt, idx) => idx === handle.pointIndex ? roundedCoord : pt)
      if (zoneError(ring)) return undefined
      return {
        ...project,
        zones: project.zones.map(item => item.id === handle.id ? { ...item, ring } : item),
      }
    }
    case 'range':
      return {
        ...project,
        rangeRings: project.rangeRings.map(item => item.id === handle.id ? { ...item, center: roundedCoord } : item),
      }
    case 'unit':
      return {
        ...project,
        units: project.units.map(item => item.id === handle.id ? { ...item, position: roundedCoord } : item),
      }
    case 'area': {
      const style = project.land[handle.id]
      if (!style?.outline || !style.outline.ring[handle.pointIndex]) return undefined
      const ring = style.outline.ring.map((pt, idx) => idx === handle.pointIndex ? roundedCoord : pt)
      if (outlineError(ring)) return undefined
      return {
        ...project,
        land: { ...project.land, [handle.id]: { ...style, outline: { ...style.outline, ring } } },
      }
    }
  }
}

function offsetCoord([lon, lat]: Coordinate, dLon = 0.6, dLat = 0.6): Coordinate {
  return [wrapLongitude(lon + dLon), clamp(lat + dLat, -89.5, 89.5)]
}

export function duplicateCanvasItem(
  project: Project,
  selection: Selection,
): { project: Project, selection: NonNullable<Selection> } | undefined {
  if (!selection) return undefined
  switch (selection.kind) {
    case 'image': {
      if (project.images.length >= maxImages) return undefined
      const src = project.images.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'img-' + crypto.randomUUID()
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 80), x: clamp(src.x + 4, -100, 100), y: clamp(src.y + 4, -100, 100) }
      return { project: { ...project, images: [...project.images, copy] }, selection: { kind: 'image', id } }
    }
    case 'annotation': {
      if (project.annotations.length >= 8) return undefined
      const src = project.annotations.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'ann-' + crypto.randomUUID()
      const copy = { ...src, id, anchor: offsetCoord(src.anchor) }
      return { project: { ...project, annotations: [...project.annotations, copy] }, selection: { kind: 'annotation', id } }
    }
    case 'arrow': {
      if (project.arrows.length >= maxAttackArrows) return undefined
      const src = project.arrows.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'arrow-' + crypto.randomUUID()
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 64), path: src.path.map(pt => offsetCoord(pt)) }
      return { project: { ...project, arrows: [...project.arrows, copy] }, selection: { kind: 'arrow', id } }
    }
    case 'strike': {
      if (project.strikes.length >= maxStrikeMarkers) return undefined
      const src = project.strikes.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'strike-' + crypto.randomUUID()
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 64), points: src.points.map(pt => offsetCoord(pt)) }
      return { project: { ...project, strikes: [...project.strikes, copy] }, selection: { kind: 'strike', id } }
    }
    case 'overlay': {
      if (project.overlays.length >= maxNewsOverlays) return undefined
      const src = project.overlays.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'ov-' + crypto.randomUUID()
      const copy = { ...src, id }
      return { project: { ...project, overlays: [...project.overlays, copy] }, selection: { kind: 'overlay', id } }
    }
    case 'zone': {
      if (project.zones.length >= maxControlZones) return undefined
      const src = project.zones.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'zone-' + crypto.randomUUID()
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 64), ring: src.ring.map(pt => offsetCoord(pt)), morphRing: src.morphRing?.map(pt => offsetCoord(pt)) }
      return { project: { ...project, zones: [...project.zones, copy] }, selection: { kind: 'zone', id } }
    }
    case 'range': {
      if (project.rangeRings.length >= maxRangeRings) return undefined
      const src = project.rangeRings.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'range-' + crypto.randomUUID()
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 64), center: offsetCoord(src.center) }
      return { project: { ...project, rangeRings: [...project.rangeRings, copy] }, selection: { kind: 'range', id } }
    }
    case 'unit': {
      if (project.units.length >= maxUnitSymbols) return undefined
      const src = project.units.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'unit-' + crypto.randomUUID()
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 48), position: offsetCoord(src.position) }
      return { project: { ...project, units: [...project.units, copy] }, selection: { kind: 'unit', id } }
    }
    case 'motion': {
      if (project.illustrations.length >= maxIllustrations) return undefined
      const src = project.illustrations.find(item => item.id === selection.id)
      if (!src) return undefined
      const id = 'mot-' + crypto.randomUUID()
      const path = src.path.map(pt => offsetCoord(pt))
      if (pathError(path)) return undefined
      const copy = { ...src, id, name: (src.name + ' copy').slice(0, 60), path }
      return { project: { ...project, illustrations: [...project.illustrations, copy] }, selection: { kind: 'motion', id } }
    }
    default:
      return undefined
  }
}

function moveToEnd<T extends { id: string }>(items: readonly T[], id: string): T[] | undefined {
  const index = items.findIndex(item => item.id === id)
  if (index === -1 || index === items.length - 1) return undefined
  return [...items.slice(0, index), ...items.slice(index + 1), items[index]]
}

export function bringCanvasItemForward(project: Project, selection: Selection): Project | undefined {
  if (!selection) return undefined
  switch (selection.kind) {
    case 'image': {
      const images = moveToEnd(project.images, selection.id)
      return images ? { ...project, images } : undefined
    }
    case 'annotation': {
      const annotations = moveToEnd(project.annotations, selection.id)
      return annotations ? { ...project, annotations } : undefined
    }
    case 'arrow': {
      const arrows = moveToEnd(project.arrows, selection.id)
      return arrows ? { ...project, arrows } : undefined
    }
    case 'strike': {
      const strikes = moveToEnd(project.strikes, selection.id)
      return strikes ? { ...project, strikes } : undefined
    }
    case 'overlay': {
      const overlays = moveToEnd(project.overlays, selection.id)
      return overlays ? { ...project, overlays } : undefined
    }
    case 'zone': {
      const zones = moveToEnd(project.zones, selection.id)
      return zones ? { ...project, zones } : undefined
    }
    case 'range': {
      const rangeRings = moveToEnd(project.rangeRings, selection.id)
      return rangeRings ? { ...project, rangeRings } : undefined
    }
    case 'unit': {
      const units = moveToEnd(project.units, selection.id)
      return units ? { ...project, units } : undefined
    }
    case 'motion': {
      const illustrations = moveToEnd(project.illustrations, selection.id)
      return illustrations ? { ...project, illustrations } : undefined
    }
    default:
      return undefined
  }
}

export function canLinkSelectionToCue(selection: Selection) {
  if (!selection) return false
  return ['image', 'annotation', 'arrow', 'strike', 'overlay', 'zone', 'range', 'unit', 'motion', 'country', 'area', 'pin'].includes(selection.kind)
}

export function linkCanvasItemToCue(project: Project, selection: Selection, cueId: string): Project | undefined {
  if (!selection) return undefined
  const timeline = routeTimeline(project)
  if (!timeline || !timeline.cues.some(cue => cue.id === cueId)) return undefined
  const trigger = { kind: 'cue' as const, id: cueId }
  switch (selection.kind) {
    case 'image':
      return { ...project, images: project.images.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'annotation':
      return { ...project, annotations: project.annotations.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'arrow':
      return { ...project, arrows: project.arrows.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'strike':
      return { ...project, strikes: project.strikes.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'overlay':
      return { ...project, overlays: project.overlays.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'zone':
      return { ...project, zones: project.zones.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'range':
      return { ...project, rangeRings: project.rangeRings.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'unit':
      return { ...project, units: project.units.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'motion':
      return { ...project, illustrations: project.illustrations.map(item => item.id === selection.id ? { ...item, start: trigger } : item) }
    case 'country':
      return project.effects.countries[selection.id]
        ? { ...project, effects: { ...project.effects, countries: { ...project.effects.countries, [selection.id]: { ...project.effects.countries[selection.id], trigger } } } }
        : undefined
    case 'pin':
      return project.effects.pins[selection.id]
        ? { ...project, effects: { ...project.effects, pins: { ...project.effects.pins, [selection.id]: { ...project.effects.pins[selection.id], trigger } } } }
        : undefined
    case 'area':
      return project.land[selection.id]
        ? { ...project, land: { ...project.land, [selection.id]: { ...project.land[selection.id], trigger } } }
        : undefined
    default:
      return undefined
  }
}

export function setCameraKeyFromPose(
  project: Project,
  frame: number,
  rawPose: CameraPose,
  getPose: (f: number) => CameraPose | undefined,
): { timeline: Timeline, shotId: string } | undefined {
  if (project.preset === 'reveal') return undefined
  const frames = frameCount(project)
  const timeline = routeTimeline(project) ?? createTimeline(routeLegCount(project), frames)
  const pose = clampCameraPose(rawPose)
  const cues = timeline.cues
  const atFrame = clamp(Math.round(frame), 0, timeline.end - 1)

  const containing = timeline.shots.find(shot => {
    const r = shotRange(shot, cues)
    return atFrame >= r.start && atFrame <= r.end
  })

  if (containing) {
    const updatedKey = (existing: CameraKey, targetFrame: number): CameraKey => ({
      ...pose,
      frame: targetFrame,
      easing: existing.easing,
      cue: existing.cue && keyFrame(existing, cues) === targetFrame ? existing.cue : undefined,
    })
    let keys = containing.keys
    const exactIdx = keys.findIndex(k => keyFrame(k, cues) === atFrame)
    if (exactIdx !== -1) {
      keys = keys.map((k, idx) => idx === exactIdx ? updatedKey(k, atFrame) : k)
    } else if (keys.length === 2) {
      keys = [keys[0], { ...pose, frame: atFrame, easing: 'inOut' }, keys[1]]
    } else {
      let bestIdx = 0
      let bestDist = Infinity
      keys.forEach((k, idx) => {
        const d = Math.abs(keyFrame(k, cues) - atFrame)
        if (d < bestDist) {
          bestDist = d
          bestIdx = idx
        }
      })
      keys = keys.map((k, idx) => idx === bestIdx ? updatedKey(k, keyFrame(k, cues)) : k)
    }
    const shots = timeline.shots.map(s => s.id === containing.id ? { ...s, keys } : s)
    if (!validCameraTrack(shots, cues, timeline.end)) return undefined
    return { timeline: { ...timeline, shots }, shotId: containing.id }
  }

  if (timeline.shots.length >= maxCameraShots) return undefined
  const sorted = timeline.shots.map(s => shotRange(s, cues)).sort((a, b) => a.start - b.start)
  const prevEnd = sorted.filter(r => r.end <= atFrame).at(-1)?.end ?? 0
  const nextStart = sorted.find(r => r.start >= atFrame)?.start ?? timeline.end - 1
  if (nextStart - prevEnd < 2) return undefined

  let start: number
  let end: number
  if (atFrame - prevEnd >= 2) {
    start = Math.max(prevEnd, atFrame - fps)
    end = atFrame
  } else {
    start = atFrame
    end = Math.min(nextStart, atFrame + fps)
  }
  if (end - start < 2) return undefined

  const rawStart = start === atFrame ? pose : getPose(start)
  const rawEnd = end === atFrame ? pose : getPose(end)
  const rawMid = getPose(Math.round((start + end) / 2))
  if (!rawStart || !rawEnd || !rawMid) return undefined

  const shotId = 'shot-' + crypto.randomUUID()
  const shot: CameraShot = createCameraShot(
    shotId,
    'zoom',
    start,
    end,
    clampCameraPose(rawStart),
    clampCameraPose(rawEnd),
    clampCameraPose(rawMid),
  )
  const shots = [...timeline.shots, shot]
  if (!validCameraTrack(shots, cues, timeline.end)) return undefined
  return { timeline: { ...timeline, shots }, shotId }
}
