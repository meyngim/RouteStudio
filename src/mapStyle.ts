export type MapStyle = {
  name: string
  water: string
  land: string
  border: string
  administrative: string
  brightness: number
  contrast: number
  saturation: number
  hue: number
  vignette: boolean
}

export const mapStylePresets = {
  cinematic: {
    name: 'Cinematic', water: '#152e44', land: '#344e50', border: '#8ba8af', administrative: '#a2b6ba',
    brightness: 0.58, contrast: 1.17, saturation: 0.68, hue: 0, vignette: true,
  },
  natural: {
    name: 'Natural', water: '#55869a', land: '#a6b9a5', border: '#243f4e', administrative: '#304d59',
    brightness: 0.91, contrast: 1.07, saturation: 0.9, hue: 0, vignette: false,
  },
  paper: {
    name: 'Field Atlas', water: '#91b5be', land: '#e8d7ae', border: '#544737', administrative: '#746651',
    brightness: 1.05, contrast: 0.85, saturation: 0.48, hue: 0.24, vignette: false,
  },
  dusk: {
    name: 'Pacific Dusk', water: '#233653', land: '#665968', border: '#d5aeb2', administrative: '#b291a4',
    brightness: 0.73, contrast: 1.13, saturation: 0.62, hue: -0.42, vignette: true,
  },
} as const satisfies Record<string, MapStyle>

export const presetStyles: readonly MapStyle[] = Object.values(mapStylePresets)
export const mapStyleNameLimit = 32
export const maxSavedStyles = 16

export const flatStyleColors = {
  water: 'Water', land: 'Land', border: 'Country borders', administrative: 'Administrative borders',
} as const
export const globeStyleSliders = {
  brightness: { label: 'Brightness', min: 0.3, max: 1.5 },
  contrast: { label: 'Contrast', min: 0.5, max: 1.6 },
  saturation: { label: 'Saturation', min: 0, max: 1.5 },
  hue: { label: 'Hue', min: -3.14, max: 3.14 },
} as const

export function parseMapStyle(value: unknown): MapStyle | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return
  const { name, water, land, border, administrative, brightness, contrast, saturation, hue, vignette } = value as MapStyle
  const validColor = (color: unknown) => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)
  if (typeof name !== 'string' || !name.trim() || name.length > mapStyleNameLimit || typeof vignette !== 'boolean'
    || ![water, land, border, administrative].every(validColor)) return
  const grade = { brightness, contrast, saturation, hue }
  for (const key of Object.keys(globeStyleSliders) as (keyof typeof globeStyleSliders)[]) {
    const { min, max } = globeStyleSliders[key]
    if (!Number.isFinite(grade[key]) || grade[key] < min || grade[key] > max) return
  }
  return { name: name.trim(), water: water.toLowerCase(), land: land.toLowerCase(), border: border.toLowerCase(),
    administrative: administrative.toLowerCase(), brightness, contrast, saturation, hue, vignette }
}

export function sameStyle(a: MapStyle, b: MapStyle) {
  return (Object.keys(a) as (keyof MapStyle)[]).every(key => a[key] === b[key])
}

const libraryKey = 'route-studio.map-styles.v1'
export function loadStyles(): MapStyle[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(libraryKey) ?? '[]')
    if (Array.isArray(data)) {
      const styles = data.slice(0, maxSavedStyles).map(parseMapStyle).filter(style => style !== undefined)
      const names = new Set(presetStyles.map(style => style.name.toLowerCase()))
      return styles.filter(style => {
        const key = style.name.toLowerCase()
        if (names.has(key)) return false
        names.add(key)
        return true
      })
    }
  } catch {
    return []
  }
  return []
}

export function saveStyles(styles: MapStyle[]) {
  try {
    localStorage.setItem(libraryKey, JSON.stringify(styles))
    return true
  } catch {
    return false
  }
}
