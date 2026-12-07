import { mapStylePresets, parseMapStyle, type MapStyle } from '../../mapStyle'
import { routeColors, type Project } from '../../project'
import { frameCount } from '../../timeline'

export type BrandKit = {
  id: string
  name: string
  builtin?: true
  mapStyle: MapStyle
  routeColor: Project['routeColor']
  accentColor: string
  sourceCredit: string
  neutralDefaults: boolean
}

const storageKey = 'route-studio.brandkits.v1'
const maxCustomKits = 12

export const builtinBrandKits: readonly BrandKit[] = [
  {
    id: 'builtin-breaking',
    name: 'Breaking News Dark',
    builtin: true,
    mapStyle: mapStylePresets.cinematic,
    routeColor: 'coral',
    accentColor: '#e04f4f',
    sourceCredit: 'Source: Open-source reporting',
    neutralDefaults: false,
  },
  {
    id: 'builtin-documentary',
    name: 'Documentary Paper',
    builtin: true,
    mapStyle: mapStylePresets.paper,
    routeColor: 'gold',
    accentColor: '#f2b84b',
    sourceCredit: 'Source: Editorial research',
    neutralDefaults: true,
  },
]

function validKit(item: unknown): item is BrandKit {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) return false
  const rec = item as Record<string, unknown>
  try {
    return typeof rec.id === 'string' && rec.id.length > 0 && rec.id.length <= 80
      && typeof rec.name === 'string' && rec.name.trim().length > 0 && rec.name.length <= 48
      && typeof rec.routeColor === 'string' && Object.hasOwn(routeColors, rec.routeColor)
      && typeof rec.accentColor === 'string' && /^#[\da-f]{6}$/i.test(rec.accentColor)
      && typeof rec.sourceCredit === 'string' && rec.sourceCredit.length <= 120
      && typeof rec.neutralDefaults === 'boolean'
      && Boolean(parseMapStyle(rec.mapStyle))
  } catch {
    return false
  }
}

export function loadCustomBrandKits(): BrandKit[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(validKit).map(kit => ({ ...kit, builtin: undefined }))
  } catch {
    return []
  }
}

export function loadBrandKits(): BrandKit[] {
  return [...builtinBrandKits, ...loadCustomBrandKits()]
}

export function saveBrandKit(name: string, project: Project): BrandKit[] {
  const cleanName = name.trim().slice(0, 48) || 'Channel look'
  const srcOverlay = project.overlays.find(o => o.kind === 'source')
  const accent = project.overlays.find(o => o.kind !== 'source')?.accent ?? routeColors[project.routeColor].value
  const entry: BrandKit = {
    id: 'kit-' + crypto.randomUUID(),
    name: cleanName,
    mapStyle: project.mapStyle,
    routeColor: project.routeColor,
    accentColor: /^#[\da-f]{6}$/i.test(accent) ? accent : '#e04f4f',
    sourceCredit: srcOverlay?.kind === 'source' ? srcOverlay.text : '',
    neutralDefaults: project.editorial.neutralDefaults,
  }
  const nextCustom = [entry, ...loadCustomBrandKits()].slice(0, maxCustomKits)
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextCustom))
  } catch { /* ignore quota failure */ }
  return [...builtinBrandKits, ...nextCustom]
}

export function deleteBrandKit(id: string): BrandKit[] {
  const nextCustom = loadCustomBrandKits().filter(kit => kit.id !== id)
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextCustom))
  } catch { /* ignore quota failure */ }
  return [...builtinBrandKits, ...nextCustom]
}

export function applyBrandKit(project: Project, kit: BrandKit): Project {
  const routeStyles = project.routeStyles.global
    ? { ...project.routeStyles, global: { ...project.routeStyles.global, color: routeColors[kit.routeColor].value } }
    : project.routeStyles
  const hasSourceOverlay = project.overlays.some(o => o.kind === 'source')
  let overlays = project.overlays.map(ov => {
    if (ov.kind === 'source') {
      return kit.sourceCredit.trim() ? { ...ov, text: kit.sourceCredit.trim().slice(0, 120) } : ov
    }
    return { ...ov, accent: kit.accentColor }
  })
  if (!hasSourceOverlay && kit.sourceCredit.trim() && overlays.length < 8) {
    overlays = [
      ...overlays,
      {
        id: 'ov-kit-src-' + crypto.randomUUID().slice(0, 8),
        kind: 'source',
        position: 'bottom-left',
        accent: '#94a3b8',
        start: { kind: 'time', frame: 0 },
        length: frameCount(project),
        fade: false,
        text: kit.sourceCredit.trim().slice(0, 120),
      },
    ]
  }
  return {
    ...project,
    mapStyle: kit.mapStyle,
    routeColor: kit.routeColor,
    routeStyles,
    overlays,
    editorial: { ...project.editorial, neutralDefaults: kit.neutralDefaults },
  }
}
