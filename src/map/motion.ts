import { Cartesian3, Cartographic, Ellipsoid, HeadingPitchRange } from 'cesium'
import { legWaypoints } from '../routePaths'
import type { Coordinate } from './geography'
import { cameraDistance, sampleCamera, type CameraPose } from '../cameraTrack'
import { automaticTravel, fps, routeTimeline, sampleTimeline } from '../timeline'
import { activeStops, formats, type CameraSettings, type Project } from '../project'

export const clamp = (value: number) => Math.max(0, Math.min(1, value))
export const ease = (value: number) => {
  const t = clamp(value)
  return t * t * (3 - 2 * t)
}
const lerp = (start: number, end: number, fraction: number) => start + (end - start) * fraction
function cameraProgress(value: number, mode: CameraSettings['easing']) {
  const t = clamp(value)
  if (mode === 'linear') return t
  if (mode === 'cinematic') return t ** 3 * (t * (t * 6 - 15) + 10)
  return ease(t)
}

function varyDistance(start: number, end: number, progress: number) {
  return start * Math.pow(end / start, progress)
}

const earthRadius = 6371008.8
const radians = Math.PI / 180
const degrees = 180 / Math.PI
const ellipsoid = Ellipsoid.WGS84

function unitVector([longitude, latitude]: Coordinate) {
  const lon = longitude * radians
  const lat = latitude * radians
  return new Cartesian3(Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat))
}

function greatCircle(from: Coordinate, to: Coordinate) {
  const start = unitVector(from)
  const finish = unitVector(to)
  const normal = Cartesian3.cross(start, finish, new Cartesian3())
  const sinAngle = Cartesian3.magnitude(normal)
  const cosAngle = Cartesian3.dot(start, finish)
  const angle = Math.atan2(sinAngle, cosAngle)
  if (sinAngle < 1e-12) {
    const reference = Math.abs(start.z) > 0.8 ? Cartesian3.UNIT_X : Cartesian3.UNIT_Z
    Cartesian3.cross(start, reference, normal)
  }
  const tangent = Cartesian3.normalize(Cartesian3.cross(normal, start, normal), normal)
  const distance = angle * earthRadius

  function at(fraction: number, height = 0) {
    const turn = fraction * angle
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    const x = cos * start.x + sin * tangent.x
    const y = cos * start.y + sin * tangent.y
    const z = cos * start.z + sin * tangent.z
    return Cartesian3.fromRadians(Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y)), height)
  }
  return { at, distance }
}

export const samplesPerLeg = 80

function pathLeg(points: Coordinate[], flight: boolean) {
  const sections = points.slice(1).map((point, index) => greatCircle(points[index], point))
  const distance = sections.reduce((total, section) => total + section.distance, 0)
  const arch = flight ? Math.min(450000, distance * 0.055) : Math.min(24000, distance * 0.008)
  let start = 0
  let firstSample = 0
  const spans = sections.map((section, index) => {
    const length = distance > 1e-6 ? section.distance / distance : 1 / sections.length
    const end = index === sections.length - 1 ? 1 : start + length
    // Assign at least one interval to every section so even short corners are rendered exactly.
    const lastSample = index + 1 + Math.round((samplesPerLeg - sections.length) * end)
    const span = { ...section, start, end, firstSample, lastSample }
    start = end
    firstSample = lastSample
    return span
  })

  const spanAt = (progress: number) => spans.find(span => progress <= span.end) ?? spans.at(-1)!
  function at(progress: number) {
    const span = spanAt(progress)
    const fraction = span.end > span.start ? (progress - span.start) / (span.end - span.start) : 0
    return span.at(fraction)
  }

  function sampleIndex(progress: number) {
    if (progress <= 0 || progress >= 1) return clamp(progress) * samplesPerLeg
    const span = spanAt(progress)
    const fraction = span.end > span.start ? (progress - span.start) / (span.end - span.start) : 0
    return lerp(span.firstSample, span.lastSample, fraction)
  }

  function samplePosition(index: number) {
    const span = spans.find(section => index <= section.lastSample) ?? spans.at(-1)!
    const fraction = (index - span.firstSample) / (span.lastSample - span.firstSample)
    const progress = lerp(span.start, span.end, fraction)
    return span.at(fraction, arch * Math.sin(progress * Math.PI))
  }
  return { at, distance, sampleIndex, samplePosition }
}

export function createMotion(project: Project) {
  const stops = activeStops(project)
  const paths = stops.slice(1).map((city, index): Coordinate[] => {
    const from = stops[index]
    return [[from.longitude, from.latitude], ...(legWaypoints(project.routePaths, from.id, city.id) ?? []), [city.longitude, city.latitude]]
  })
  const legs = paths.map(points => pathLeg(points, project.preset === 'flight'))
  const sampleCount = legs.length * samplesPerLeg
  const stopPositions = stops.map(city => Cartesian3.fromDegrees(city.longitude, city.latitude))
  const route = legs.length ? Array.from({ length: sampleCount + 1 }, (_, index) => {
    const legIndex = Math.min(legs.length - 1, Math.floor(index / samplesPerLeg))
    return legs[legIndex].samplePosition(index - legIndex * samplesPerLeg)
  }) : []

  function location(progress: number) {
    if (!legs.length) return stopPositions[0]
    const step = clamp(progress) * legs.length
    const index = Math.min(legs.length - 1, Math.floor(step))
    return legs[index].at(step - index)
  }

  const area = Array.from({ length: Math.max(1, legs.length * 4 + 1) }, (_, index) => {
    const cartographic = ellipsoid.cartesianToCartographic(location(legs.length ? index / (legs.length * 4) : 0))!
    return [cartographic.longitude * degrees, cartographic.latitude * degrees] as const
  })

  function routeHead(progress: number) {
    const step = clamp(progress) * legs.length
    const index = Math.min(legs.length - 1, Math.floor(step))
    return index < 0 ? 0 : index * samplesPerLeg + legs[index].sampleIndex(step - index)
  }

  function baseFrame(index: number, settings: Project) {
    const t = clamp(index / (settings.duration * fps))
    const camera = settings.camera
    const closing = camera.closing * 1000
    const progress = (value: number) => cameraProgress(value, camera.easing)
    if (!legs.length) {
      const settle = progress((t - 0.05) / 0.77)
      return {
        target: 0,
        position: stopPositions[0],
        camera: new HeadingPitchRange(lerp(-0.21, 0.06, settle), lerp(-1.2, -1.48, settle),
          varyDistance(camera.revealOpening * 1000, closing, settle)),
        travel: 0,
        highlights: new Map([[stops[0].code, 0.42 * ease((t - 0.28) / 0.5)]]),
      }
    }

    const timeline = routeTimeline(settings)
    const opening = camera.opening * 1000
    const { width, height } = formats[settings.format]
    const aspectFactor = lerp(2.08, 1.52, clamp((width / height - 9 / 16) / (16 / 9 - 9 / 16)))
    const framingFactor = camera.framing === 'wide' ? 1.32 : 1
    const minimum = Math.max(opening, closing) * 1.16
    const overview = (distance: number) => Math.max(minimum, Math.min(13_000_000, distance * aspectFactor * framingFactor))

    if (timeline) {
      const shot = sampleTimeline(timeline, index)
      const pullBack = progress(shot.progress / 0.45)
      const pushIn = progress((shot.progress - 0.48) / 0.52)
      const wide = pullBack * (1 - pushIn)
      const start = shot.index === 0 ? opening : closing
      const range = varyDistance(varyDistance(start, overview(legs[shot.index].distance), pullBack), closing, pushIn)
      const highlights = new Map<string, number>()
      for (const [stopIndex, city] of stops.entries()) {
        const proximity = clamp(1 - Math.abs(shot.travel * legs.length - stopIndex) * 2.5)
        highlights.set(city.code, Math.max(highlights.get(city.code) ?? 0, 0.38 * proximity))
      }
      return {
        target: shot.travel,
        position: location(shot.travel),
        camera: new HeadingPitchRange(lerp(-0.11, 0.08, shot.travel), lerp(-1.46, -1.19, wide), range),
        travel: shot.travel,
        highlights,
      }
    }

    const pullBack = progress((t - 0.075) / 0.31)
    const pushIn = progress((t - 0.56) / 0.36)
    const wide = pullBack * (1 - pushIn)
    const travel = automaticTravel(index, settings.duration * fps)
    const tracking = 0.38 * pullBack + 0.23 * progress((t - 0.33) / 0.27) + 0.39 * pushIn
    const longestLeg = Math.max(...legs.map(segment => segment.distance))
    const range = varyDistance(varyDistance(opening, overview(longestLeg), pullBack), closing, pushIn)
    const highlights = new Map<string, number>()
    highlights.set(stops[0].code, 0.38 * (1 - ease((t - 0.15) / 0.21)))
    for (let index = 1; index < stops.length - 1; index += 1) {
      const proximity = 1 - Math.min(1, Math.abs(travel * legs.length - index) * 2.5)
      highlights.set(stops[index].code, Math.max(highlights.get(stops[index].code) ?? 0, proximity * 0.27))
    }
    const destination = stops.at(-1)!
    highlights.set(destination.code, Math.max(highlights.get(destination.code) ?? 0, 0.38 * ease((t - 0.61) / 0.22)))
    return {
      target: tracking,
      position: location(tracking),
      camera: new HeadingPitchRange(lerp(-0.11, 0.08, t), lerp(-1.46, -1.19, wide), range),
      travel,
      highlights,
    }
  }

  function frame(index: number, settings: Project, focusLeg?: number, draftWaypoints?: Coordinate[]) {
    const base = baseFrame(index, settings)
    if (focusLeg !== undefined && legs[focusLeg]) {
      const points = paths[focusLeg]
      const leg = draftWaypoints ? pathLeg([points[0], ...draftWaypoints, points.at(-1)!], settings.preset === 'flight')
        : legs[focusLeg]
      const target = (focusLeg + 0.5) / legs.length
      const range = Math.max(350_000, Math.min(20_000_000, leg.distance * 1.42))
      return { ...base, target, position: leg.at(0.5), camera: new HeadingPitchRange(0, -Math.PI / 2, range) }
    }
    const timeline = routeTimeline(settings)
    const pose = timeline && sampleCamera(timeline.shots, timeline.cues, index)
    const result = pose ? {
      ...base, target: pose.target, position: location(pose.target),
      camera: new HeadingPitchRange(pose.heading, pose.pitch, pose.distance * 1000),
    } : base
    const step = result.target * legs.length
    const nearest = Math.round(step)
    const magnification = settings.stopZoom[stops[nearest].id]
    if (typeof magnification === 'number' && magnification !== 100) {
      const zoomWeight = pose && pose.preset === 'earth'
        ? clamp((cameraDistance.max - pose.distance) / (cameraDistance.max - settings.camera.closing)) : 1
      result.camera.range /= lerp(1, magnification / 100, zoomWeight * ease(1 - Math.abs(step - nearest) * 4))
    }
    return result
  }

  function cameraPose(index: number, settings: Project): CameraPose {
    const { camera, target } = frame(index, settings)
    return { target, distance: camera.range / 1000, heading: camera.heading, pitch: camera.pitch }
  }

  return { stops, stopPositions, route, routeHead, area: [...area, ...paths.flatMap(points => points.slice(1, -1))], frame, cameraPose }
}

export type Motion = ReturnType<typeof createMotion>
