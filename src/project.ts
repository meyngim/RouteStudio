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
export type Project = {
  version: 1
  preset: Preset
  stops: City[]
  format: Format
  theme: Theme
  duration: number
  zoom: number
  flags: boolean
  highlights: boolean
}

export const zoomLimits = { min: 300, max: 2400, step: 50 }
export const durationLimits = { min: 5, max: 16 }
export const maxStops = 5
export const fps = 30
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
  version: 1, preset: 'flight', stops: [phnomPenh, tokyo], format: 'landscape',
  theme: 'cinematic', duration: 8, zoom: 900, flags: true, highlights: true,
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

export function parseProject(text: string): Project {
  const data: unknown = JSON.parse(text)
  if (!record(data) || data.version !== 1
    || (data.preset !== 'flight' && data.preset !== 'reveal' && data.preset !== 'journey')
    || (data.format !== 'landscape' && data.format !== 'portrait')
    || (data.theme !== 'natural' && data.theme !== 'cinematic')
    || !Array.isArray(data.stops) || data.stops.length < 2 || data.stops.length > maxStops
    || !data.stops.every(isCity)
    || new Set(data.stops.map(city => city.id)).size !== data.stops.length
    || !inRange(data.duration, durationLimits.min, durationLimits.max) || !Number.isInteger(data.duration)
    || !inRange(data.zoom, zoomLimits.min, zoomLimits.max) || data.zoom % zoomLimits.step !== 0
    || typeof data.flags !== 'boolean' || typeof data.highlights !== 'boolean') {
    throw new Error('Choose a valid Route Studio project file.')
  }
  return {
    version: 1, preset: data.preset, stops: data.stops, format: data.format,
    theme: data.theme, duration: data.duration, zoom: data.zoom,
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
