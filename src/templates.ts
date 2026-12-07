import { annotationTextLimit, normalizeAnnotationText, type Annotation } from './annotations'
import { createCameraShot } from './cameraTrack'
import { countryPalettes, type CountryStyle, type PinStyle } from './effects'
import { wrapLongitude, type Coordinate } from './map/geography'
import { mapStylePresets, type MapStyle } from './mapStyle'
import type { AttackArrow, NewsOverlay, StrikeMarker } from './newsLayers'
import { defaultEditorial, type ControlZone, type RangeRing, type UnitSymbol } from './newsPack2'
import {
  defaultProject, durationLimits, fps, maxStops, phnomPenh, tokyo,
  type City, type Format, type Project,
} from './project'
import { createTimeline, maxTimelineFrames, type Cue } from './timeline'

export type TemplateId = 'reveal' | 'earth' | 'flight' | 'journey' | 'incident' | 'offensive' | 'frontline' | 'range'

export type StoryTemplate = {
  id: TemplateId
  label: string
  tagline: string
  minStops: number
  maxStops: number
  defaultView: Project['view']
  defaultDuration: number
  defaultStyleId: keyof typeof mapStylePresets
}

export const storyTemplates: readonly StoryTemplate[] = [
  {
    id: 'reveal',
    label: 'Location Reveal',
    tagline: 'Zoom into a location with a country highlight and pin.',
    minStops: 1,
    maxStops: 1,
    defaultView: 'globe',
    defaultDuration: 8,
    defaultStyleId: 'cinematic',
  },
  {
    id: 'earth',
    label: 'Earth to City',
    tagline: 'Open on the full globe and zoom straight into a city.',
    minStops: 1,
    maxStops: 2,
    defaultView: 'globe',
    defaultDuration: 10,
    defaultStyleId: 'cinematic',
  },
  {
    id: 'flight',
    label: 'Flight / Travel',
    tagline: 'Animated arc between two cities.',
    minStops: 2,
    maxStops: 2,
    defaultView: 'globe',
    defaultDuration: 8,
    defaultStyleId: 'dusk',
  },
  {
    id: 'journey',
    label: 'Multi-Stop Journey',
    tagline: 'Documentary route across 2 to 10 places with holds.',
    minStops: 2,
    maxStops: 10,
    defaultView: 'flat',
    defaultDuration: 14,
    defaultStyleId: 'paper',
  },
  {
    id: 'incident',
    label: 'Flashpoint / Incident',
    tagline: 'News or conflict spotlight with strike rings, lower third, and source credit.',
    minStops: 1,
    maxStops: 1,
    defaultView: 'globe',
    defaultDuration: 8,
    defaultStyleId: 'cinematic',
  },
  {
    id: 'offensive',
    label: 'Troop Movement',
    tagline: 'Advance arrow between two places with date counter, legend, and source credit.',
    minStops: 2,
    maxStops: 2,
    defaultView: 'flat',
    defaultDuration: 10,
    defaultStyleId: 'cinematic',
  },
  {
    id: 'frontline',
    label: 'Front Line Change',
    tagline: 'Morphing control zone with jagged border, date counter, legend, and source credit.',
    minStops: 1,
    maxStops: 1,
    defaultView: 'flat',
    defaultDuration: 10,
    defaultStyleId: 'cinematic',
  },
  {
    id: 'range',
    label: 'Range / Threat Radius',
    tagline: 'Concentric geodesic weapon or radar rings with unit marker and source credit.',
    minStops: 1,
    maxStops: 1,
    defaultView: 'globe',
    defaultDuration: 8,
    defaultStyleId: 'dusk',
  },
]

export type TemplateOptions = {
  view: Project['view']
  mapStyle: MapStyle
  format: Format
  durationSeconds: number
  headline?: string
}

function uniqueStops(places: readonly City[]): City[] {
  const seen = new Set<string>()
  const list: City[] = []
  for (const place of places) {
    if (seen.has(place.id)) continue
    seen.add(place.id)
    list.push(place)
    if (list.length >= maxStops) break
  }
  if (list.length === 0) list.push(phnomPenh)
  return list
}

function padPair(primary: City, asDestination = false): City[] {
  const fallback = primary.id === tokyo.id ? phnomPenh : tokyo
  return asDestination ? [fallback, primary] : [primary, fallback]
}

function clampDuration(seconds: number) {
  return Math.max(durationLimits.min, Math.min(durationLimits.max, Math.round(seconds)))
}

function clampFrames(seconds: number) {
  return Math.max(2 * fps, Math.min(maxTimelineFrames, Math.round(seconds * fps)))
}

function buildHeadlineAnnotation(text: string | undefined, anchorCity: City, startFrame: number, totalFrames: number, color: string): Annotation[] {
  const normalized = text ? normalizeAnnotationText(text).slice(0, annotationTextLimit) : ''
  if (!normalized) return []
  const start = Math.max(0, Math.min(totalFrames - 1, startFrame))
  return [{
    id: 'headline-1',
    text: normalized,
    anchor: [anchorCity.longitude, anchorCity.latitude],
    size: 36,
    color,
    fade: true,
    start: { kind: 'time', frame: start },
    length: Math.max(1, totalFrames - start),
  }]
}

export function buildTemplateProject(templateId: TemplateId, rawPlaces: readonly City[], options: TemplateOptions): Project {
  const places = uniqueStops(rawPlaces)
  const duration = clampDuration(options.durationSeconds)
  const base: Project = {
    ...defaultProject,
    view: options.view,
    mapStyle: options.mapStyle,
    format: options.format,
    duration,
    geography: { ...defaultProject.geography, labels: {} },
    effects: { countries: {}, pins: {} },
    annotations: [],
    arrows: [],
    strikes: [],
    overlays: [],
    zones: [],
    rangeRings: [],
    units: [],
    editorial: defaultEditorial,
    images: [],
    illustrations: [],
    land: {},
    stopZoom: {},
    routePaths: [],
    routeStyles: { legs: [] },
    labels: {},
    timeline: null,
    narrationStart: 0,
  }

  if (templateId === 'reveal') {
    const target = places[0]
    const totalFrames = duration * fps
    const countries: Record<string, CountryStyle> = /^[A-Z0-9]{3}$/.test(target.code)
      ? {
          [target.code]: {
            effect: 'fade',
            fill: countryPalettes.jade.fill,
            border: countryPalettes.jade.border,
            opacity: 0.42,
            width: 3,
            duration: fps,
            trigger: { kind: 'time', frame: Math.min(totalFrames - 1, Math.round(fps * 1.2)) },
          },
        }
      : {}
    const pins: Record<string, PinStyle> = {
      [target.id]: {
        effect: 'drop',
        color: '#91f3cb',
        size: 24,
        duration: Math.round(fps * 0.7),
        trigger: { kind: 'time', frame: Math.min(totalFrames - 1, fps) },
        callout: true,
      },
    }
    return {
      ...base,
      preset: 'reveal',
      stops: padPair(target),
      geography: { ...base.geography, countries: true, cities: true },
      effects: { countries, pins },
      annotations: buildHeadlineAnnotation(options.headline, target, Math.round(fps * 1.5), totalFrames, '#91f3cb'),
    }
  }

  if (templateId === 'incident') {
    const target = places[0]
    const totalFrames = duration * fps
    const strikeStart = Math.min(totalFrames - 1, Math.round(fps * 1.1))
    const countries: Record<string, CountryStyle> = /^[A-Z0-9]{3}$/.test(target.code)
      ? {
          [target.code]: {
            effect: 'outline',
            fill: '#d9534f',
            border: '#ff8a80',
            opacity: 0.36,
            width: 4,
            duration: fps,
            trigger: { kind: 'time', frame: Math.min(totalFrames - 1, Math.round(fps * 0.8)) },
          },
        }
      : {}
    const pins: Record<string, PinStyle> = {
      [target.id]: {
        effect: 'pulse',
        color: '#ff6b6b',
        size: 38,
        duration: Math.round(fps * 1.5),
        trigger: { kind: 'time', frame: Math.min(totalFrames - 1, fps) },
        callout: true,
      },
    }
    const strikes: StrikeMarker[] = [{
      id: 'strike-incident-1',
      name: target.name + ' impact',
      points: [[target.longitude, target.latitude]],
      color: '#e04f4f',
      size: 56,
      rings: 3,
      icon: 'burst',
      start: { kind: 'time', frame: strikeStart },
      duration: Math.round(fps * 1.5),
      stagger: 0,
      linger: true,
    }]
    const overlays: NewsOverlay[] = [
      {
        id: 'ov-incident-lt',
        kind: 'lowerThird',
        position: 'bottom-left',
        accent: '#e04f4f',
        start: { kind: 'time', frame: Math.round(fps * 0.6) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.6)),
        fade: true,
        title: (options.headline?.trim() || target.name).slice(0, 80),
        subtitle: target.country,
      },
      {
        id: 'ov-incident-src',
        kind: 'source',
        position: 'bottom-right',
        accent: '#94a3b8',
        start: { kind: 'time', frame: 0 },
        length: totalFrames,
        fade: false,
        text: 'Source: Open-source reporting',
      },
    ]
    return {
      ...base,
      preset: 'reveal',
      stops: padPair(target),
      geography: { ...base.geography, countries: true, cities: true, boundaries: true },
      effects: { countries, pins },
      strikes,
      overlays,
    }
  }

  if (templateId === 'offensive') {
    const stops = places.length >= 2 ? places.slice(0, 2) : padPair(places[0])
    const [from, to] = stops
    const useTimeline = options.durationSeconds > durationLimits.max
    const totalFrames = useTimeline ? clampFrames(options.durationSeconds) : duration * fps
    const timeline = useTimeline ? createTimeline(1, totalFrames) : null
    const dLon = wrapLongitude(to.longitude - from.longitude)
    const dLat = to.latitude - from.latitude
    const mid: Coordinate = [
      wrapLongitude(from.longitude + dLon * 0.5 - dLat * 0.16),
      Math.max(-85, Math.min(85, from.latitude + dLat * 0.5 + dLon * 0.16)),
    ]
    const arrowStart = Math.min(totalFrames - 2, Math.round(fps * 1.2))
    const drawLength = Math.max(fps, Math.round(totalFrames * 0.45))
    const arrows: AttackArrow[] = [{
      id: 'arrow-offensive-1',
      name: `${from.name} → ${to.name} advance`,
      path: [[from.longitude, from.latitude], mid, [to.longitude, to.latitude]],
      color: '#e04f4f',
      style: 'solid',
      width: 28,
      taper: true,
      start: { kind: 'time', frame: arrowStart },
      drawLength,
      holdLength: Math.max(0, totalFrames - arrowStart - drawLength),
      easing: 'inOut',
    }]
    const overlays: NewsOverlay[] = [
      {
        id: 'ov-off-date',
        kind: 'dateCounter',
        position: 'top-right',
        accent: '#f2b84b',
        start: { kind: 'time', frame: 0 },
        length: totalFrames,
        fade: true,
        label: 'TIMELINE',
        startDate: '2025-02-01',
        endDate: '2025-02-08',
      },
      {
        id: 'ov-off-legend',
        kind: 'legend',
        position: 'bottom-right',
        accent: '#e04f4f',
        start: { kind: 'time', frame: Math.round(fps * 0.5) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.5)),
        fade: true,
        title: 'Key',
        entries: [
          { label: 'Advance axis', color: '#e04f4f', shape: 'arrow' },
        ],
      },
      {
        id: 'ov-off-src',
        kind: 'source',
        position: 'bottom-left',
        accent: '#94a3b8',
        start: { kind: 'time', frame: 0 },
        length: totalFrames,
        fade: false,
        text: 'Source: Open-source reporting',
      },
      ...(options.headline?.trim() ? [{
        id: 'ov-off-lt',
        kind: 'lowerThird' as const,
        position: 'top-left' as const,
        accent: '#e04f4f',
        start: { kind: 'time' as const, frame: Math.round(fps * 0.6) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.6)),
        fade: true,
        title: options.headline.trim().slice(0, 80),
        subtitle: `${from.name} to ${to.name}`,
      }] : []),
    ]
    return {
      ...base,
      preset: 'flight',
      stops,
      timeline,
      geography: { ...base.geography, countries: true, cities: true, boundaries: true },
      arrows,
      overlays,
    }
  }

  if (templateId === 'frontline') {
    const target = places[0]
    const totalFrames = duration * fps
    const lon = target.longitude
    const lat = target.latitude
    const clampLat = (v: number) => Math.max(-85, Math.min(85, v))
    const ringA: Coordinate[] = [
      [wrapLongitude(lon - 1.1), clampLat(lat + 0.8)],
      [wrapLongitude(lon + 0.7), clampLat(lat + 0.9)],
      [wrapLongitude(lon + 0.9), clampLat(lat - 0.7)],
      [wrapLongitude(lon - 1.0), clampLat(lat - 0.8)],
    ]
    const ringB: Coordinate[] = [
      [wrapLongitude(lon - 1.1), clampLat(lat + 0.8)],
      [wrapLongitude(lon + 1.5), clampLat(lat + 1.1)],
      [wrapLongitude(lon + 1.7), clampLat(lat - 0.9)],
      [wrapLongitude(lon - 1.0), clampLat(lat - 0.8)],
    ]
    const zones: ControlZone[] = [{
      id: 'zone-frontline-1',
      name: target.name + ' sector',
      ring: ringA,
      morphRing: ringB,
      fill: '#e04f4f',
      opacity: 0.3,
      border: '#ff8a80',
      hatch: 'diagonal',
      frontLine: 'jagged',
      start: { kind: 'time', frame: 0 },
      length: totalFrames,
      morphDelay: Math.round(fps * 1.2),
      morphDuration: Math.max(fps, totalFrames - Math.round(fps * 2.4)),
      source: 'Open-source reporting',
      asOf: '2025-02-08',
    }]
    const overlays: NewsOverlay[] = [
      {
        id: 'ov-front-date',
        kind: 'dateCounter',
        position: 'top-right',
        accent: '#f2b84b',
        start: { kind: 'time', frame: 0 },
        length: totalFrames,
        fade: true,
        label: 'CONTROL SHIFT',
        startDate: '2025-01-15',
        endDate: '2025-02-08',
      },
      {
        id: 'ov-front-legend',
        kind: 'legend',
        position: 'bottom-right',
        accent: '#e04f4f',
        start: { kind: 'time', frame: Math.round(fps * 0.4) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.4)),
        fade: true,
        title: 'Key',
        entries: [{ label: 'Reported control zone', color: '#e04f4f', shape: 'swatch' }],
      },
      {
        id: 'ov-front-src',
        kind: 'source',
        position: 'bottom-left',
        accent: '#94a3b8',
        start: { kind: 'time', frame: 0 },
        length: totalFrames,
        fade: false,
        text: 'Source: Open-source reporting (Feb 2025)',
      },
      ...(options.headline?.trim() ? [{
        id: 'ov-front-lt',
        kind: 'lowerThird' as const,
        position: 'top-left' as const,
        accent: '#e04f4f',
        start: { kind: 'time' as const, frame: Math.round(fps * 0.5) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.5)),
        fade: true,
        title: options.headline.trim().slice(0, 80),
        subtitle: target.country,
      }] : []),
    ]
    return {
      ...base,
      preset: 'reveal',
      stops: padPair(target),
      geography: { ...base.geography, countries: true, cities: true, boundaries: true },
      zones,
      overlays,
    }
  }

  if (templateId === 'range') {
    const target = places[0]
    const totalFrames = duration * fps
    const center: Coordinate = [target.longitude, target.latitude]
    const rangeRings: RangeRing[] = [
      {
        id: 'range-inner-1',
        name: 'Short-range system',
        center,
        radiusKm: 300,
        unit: 'km',
        color: '#f2b84b',
        fillOpacity: 0.14,
        sweep: true,
        showLabel: true,
        start: { kind: 'time', frame: Math.round(fps * 0.5) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.5)),
      },
      {
        id: 'range-outer-1',
        name: 'Extended range',
        center,
        radiusKm: 750,
        unit: 'km',
        color: '#e04f4f',
        fillOpacity: 0.08,
        sweep: false,
        showLabel: true,
        start: { kind: 'time', frame: Math.round(fps * 1.1) },
        length: Math.max(fps, totalFrames - Math.round(fps * 1.1)),
      },
    ]
    const units: UnitSymbol[] = [{
      id: 'unit-battery-1',
      name: target.name + ' battery',
      position: center,
      symbol: 'artillery',
      affiliation: 'hostile',
      size: 38,
      showLabel: false,
      start: { kind: 'time', frame: 0 },
      length: totalFrames,
    }]
    const overlays: NewsOverlay[] = [
      {
        id: 'ov-range-lt',
        kind: 'lowerThird',
        position: 'bottom-left',
        accent: '#f2b84b',
        start: { kind: 'time', frame: Math.round(fps * 0.6) },
        length: Math.max(fps, totalFrames - Math.round(fps * 0.6)),
        fade: true,
        title: (options.headline?.trim() || `${target.name} Range Coverage`).slice(0, 80),
        subtitle: 'Estimated geodesic radius',
      },
      {
        id: 'ov-range-src',
        kind: 'source',
        position: 'bottom-right',
        accent: '#94a3b8',
        start: { kind: 'time', frame: 0 },
        length: totalFrames,
        fade: false,
        text: 'Source: Open-source defense estimates',
      },
    ]
    return {
      ...base,
      preset: 'reveal',
      stops: padPair(target),
      geography: { ...base.geography, countries: true, cities: true },
      rangeRings,
      units,
      overlays,
    }
  }

  if (templateId === 'earth') {
    const stops = places.length >= 2 ? places.slice(0, 2) : padPair(places[0], true)
    const target = stops[1]
    const totalFrames = clampFrames(options.durationSeconds)
    const timeline = createTimeline(1, totalFrames)
    const arrival = timeline.legs[0].arrival
    const cue: Cue = {
      id: 'cue-earth-land',
      name: 'Arrive at ' + target.name,
      frame: arrival,
      locked: false,
    }
    const pose = { target: 1, distance: 850, heading: 0, pitch: -0.95 }
    const shot = createCameraShot('shot-earth-1', 'earth', 0, arrival, pose, pose, pose, cue.id)
    return {
      ...base,
      preset: 'flight',
      stops,
      geography: { ...base.geography, countries: true, cities: true },
      timeline: { ...timeline, cues: [cue], shots: [shot] },
      effects: {
        countries: {},
        pins: {
          [target.id]: {
            effect: 'pulse',
            color: '#91f3cb',
            size: 26,
            duration: fps,
            trigger: { kind: 'cue', id: cue.id },
            callout: true,
          },
        },
      },
      annotations: buildHeadlineAnnotation(options.headline, target, arrival, totalFrames, '#91f3cb'),
    }
  }

  if (templateId === 'flight') {
    const stops = places.length >= 2 ? places.slice(0, 2) : padPair(places[0])
    const useTimeline = options.durationSeconds > durationLimits.max
    const totalFrames = useTimeline ? clampFrames(options.durationSeconds) : duration * fps
    const timeline = useTimeline ? createTimeline(1, totalFrames) : null
    const target = stops[1]
    const arrivalFrame = timeline ? timeline.legs[0].arrival : Math.round(totalFrames * 0.73)
    return {
      ...base,
      preset: 'flight',
      stops,
      timeline,
      geography: { ...base.geography, countries: true },
      annotations: buildHeadlineAnnotation(options.headline, target, arrivalFrame, totalFrames, '#91f3cb'),
    }
  }

  // Multi-stop journey
  const stops = places.length >= 2 ? places : padPair(places[0])
  const totalFrames = clampFrames(options.durationSeconds)
  const timeline = createTimeline(stops.length - 1, totalFrames)
  const pins = Object.fromEntries(stops.map((city, index): [string, PinStyle] => [
    city.id,
    {
      effect: index === 0 ? 'static' : 'drop',
      color: '#91f3cb',
      size: 22,
      duration: Math.round(fps * 0.6),
      trigger: { kind: 'arrival', id: city.id },
      callout: true,
    },
  ]))
  const finalStop = stops.at(-1)!
  const finalArrival = timeline.legs.at(-1)!.arrival
  return {
    ...base,
    preset: 'journey',
    stops,
    timeline,
    geography: { ...base.geography, countries: true, cities: true },
    effects: { countries: {}, pins },
    annotations: buildHeadlineAnnotation(options.headline, finalStop, finalArrival, totalFrames, '#91f3cb'),
  }
}
