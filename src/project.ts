import { maxTimelineFrames, parseTimeline, routeLegCount, type Timeline } from './timeline'
export { fps } from './timeline'

export type City = {
  id: string
  name: string
  country: string
  code: string
  iso: string
  longitude: number
  latitude: number
}

export const presets = {
  flight: { label: 'Flight', description: 'An animated flight between two cities.' },
  reveal: { label: 'Country Reveal', description: 'A camera move into the selected country.' },
  journey: { label: 'Route Journey', description: 'An animated route through up to five cities.' },
} as const

export const formats = {
  landscape: { width: 1920, height: 1080, label: '16:9' },
  portrait: { width: 1080, height: 1920, label: '9:16' },
} as const

export type Preset = keyof typeof presets
export type Format = keyof typeof formats
export type Theme = 'natural' | 'cinematic'
export const cameraEasing = { smooth: 'Smooth', cinematic: 'Cinematic', linear: 'Linear' } as const
export const cameraFraming = { balanced: 'Balanced', wide: 'Wide' } as const
export const routeColors = {
  mint: { name: 'Mint', value: '#8ff4cc' }, gold: { name: 'Gold', value: '#ffc681' },
  sky: { name: 'Sky', value: '#9ed4ff' }, coral: { name: 'Coral', value: '#ff9e96' },
} as const

export type CameraSettings = {
  opening: number
  closing: number
  revealOpening: number
  easing: keyof typeof cameraEasing
  framing: keyof typeof cameraFraming
}

export type Project = {
  version: 3
  preset: Preset
  stops: City[]
  format: Format
  theme: Theme
  duration: number
  timeline: Timeline | null
  narrationStart: number
  camera: CameraSettings
  labels: Record<string, string>
  routeColor: keyof typeof routeColors
  flags: boolean
  highlights: boolean
}

export const closingLimits = { min: 300, max: 2400, step: 50 }
export const openingLimits = { min: 300, max: 8000, step: 50 }
export const labelLimit = 42

const defaultCamera: CameraSettings = {
  opening: 900, closing: 900, revealOpening: 5200, easing: 'smooth', framing: 'balanced',
}
export const durationLimits = { min: 5, max: 16 }
export const maxStops = 5
const storageKey = 'route-studio.project.v1'

export const phnomPenh: City = {
  id: 'phnom-penh', name: 'Phnom Penh', country: 'Cambodia', code: 'KHM', iso: 'kh',
  longitude: 104.9282, latitude: 11.5564,
}
export const tokyo: City = {
  id: 'tokyo', name: 'Tokyo', country: 'Japan', code: 'JPN', iso: 'jp',
  longitude: 139.6917, latitude: 35.6895,
}

export const defaultProject: Project = {
  version: 3, preset: 'flight', stops: [phnomPenh, tokyo], format: 'landscape',
  theme: 'cinematic', duration: 8, timeline: null, narrationStart: 0, camera: defaultCamera, labels: {}, routeColor: 'mint', flags: true, highlights: true,
}

export function activeStops(project: Project) {
  if (project.preset === 'reveal') return project.stops.slice(0, 1)
  if (project.preset === 'flight') return [project.stops[0], project.stops.at(-1)!]
  return project.stops
}

export function assetUrl(path: string) {
  return new URL(path, document.baseURI).href
}

export function flagUrl(city: City) {
  if (city.iso === 'kh') return assetUrl('maps/cambodia-emoji.png')
  if (city.iso === 'jp') return assetUrl('maps/japan-emoji.png')
  return city.iso ? assetUrl('flags/' + city.iso + '.svg') : undefined
}

type Dict = Record<string, unknown>
function record(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function isCity(value: unknown): value is City {
  return record(value)
    && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100
    && typeof value.name === 'string' && value.name.trim().length > 0 && value.name.length <= 100
    && typeof value.country === 'string' && value.country.trim().length > 0 && value.country.length <= 100
    && typeof value.code === 'string' && /^[A-Z0-9]{3}$/.test(value.code)
    && typeof value.iso === 'string' && /^(?:[a-z]{2})?$/.test(value.iso)
    && inRange(value.longitude, -180, 180) && inRange(value.latitude, -90, 90)
}

function option<T extends string>(value: unknown, options: Record<T, unknown>): value is T {
  return typeof value === 'string' && Object.hasOwn(options, value)
}

function validDistance(value: unknown, limits: typeof closingLimits): value is number {
  return inRange(value, limits.min, limits.max) && value % limits.step === 0
}

function parseCamera(data: Dict): CameraSettings {
  if (data.version === 1 && validDistance(data.zoom, closingLimits)) {
    return { ...defaultCamera, opening: data.zoom, closing: data.zoom, revealOpening: data.format === 'portrait' ? 6500 : 5000 }
  }
  const camera = data.camera
  if (data.version !== 1 && record(camera)
    && validDistance(camera.opening, openingLimits) && validDistance(camera.revealOpening, openingLimits)
    && validDistance(camera.closing, closingLimits)
    && option(camera.easing, cameraEasing) && option(camera.framing, cameraFraming)) {
    return { opening: camera.opening, closing: camera.closing, revealOpening: camera.revealOpening, easing: camera.easing, framing: camera.framing }
  }
  throw new Error('This project has invalid camera settings.')
}

export function labelsForStops(labels: Record<string, string>, stops: City[]) {
  return Object.fromEntries(stops.flatMap(city => Object.hasOwn(labels, city.id) ? [[city.id, labels[city.id]]] : []))
}

export function parseProject(text: string): Project {
  const data: unknown = JSON.parse(text)
  if (!record(data) || (data.version !== 1 && data.version !== 2 && data.version !== 3)
    || !option(data.preset, presets) || !option(data.format, formats)
    || (data.theme !== 'natural' && data.theme !== 'cinematic')
    || !Array.isArray(data.stops) || data.stops.length < 2 || data.stops.length > maxStops
    || !data.stops.every(isCity)
    || new Set(data.stops.map(city => city.id)).size !== data.stops.length
    || !inRange(data.duration, durationLimits.min, durationLimits.max) || !Number.isInteger(data.duration)
    || typeof data.flags !== 'boolean' || typeof data.highlights !== 'boolean') {
    throw new Error('Choose a valid Route Studio project file.')
  }
  const camera = parseCamera(data)
  let labels: Record<string, string> = {}
  let routeColor: Project['routeColor'] = 'mint'
  if (data.version !== 1) {
    if (!record(data.labels) || !option(data.routeColor, routeColors)) {
      throw new Error('This project has invalid map styling.')
    }
    const entries = Object.entries(data.labels)
    if (!entries.every((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length <= labelLimit)) {
      throw new Error('This project has invalid map labels.')
    }
    labels = labelsForStops(Object.fromEntries(entries), data.stops)
    routeColor = data.routeColor
  }

  const timeline = data.version === 3 ? parseTimeline(data.timeline, data.preset === 'reveal' ? undefined : routeLegCount({ preset: data.preset, stops: data.stops })) : null
  return {
    version: 3, timeline,
    narrationStart: inRange(data.narrationStart, 0, maxTimelineFrames - 1) && Number.isInteger(data.narrationStart)
      ? data.narrationStart : 0,
    preset: data.preset, stops: data.stops, format: data.format,
    theme: data.theme, duration: data.duration, camera, labels, routeColor,
    flags: data.flags, highlights: data.highlights,
  }
}

export function loadProject() {
  try {
    const saved = localStorage.getItem(storageKey)
    return saved ? parseProject(saved) : defaultProject
  } catch {
    return defaultProject
  }
}

export function saveProject(project: Project) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(project))
    return true
  } catch {
    return false
  }
}

export function projectName(project: Project) {
  return activeStops(project).map(city => project.preset === 'reveal' ? city.country : city.name).join(' → ')
}

export function fileStem(project: Project) {
  return projectName(project).normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 95) || 'route-studio'
}

export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  return url
}
