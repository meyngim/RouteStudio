import { wrapLongitude, type Coordinate } from '../map/geography'
import { arrowPathError, maxArrowPoints, maxAttackArrows, maxStrikeMarkers, maxStrikePoints, type AttackArrow, type StrikeMarker } from '../newsLayers'
import { maxControlZones, maxZonePoints, type ControlZone } from '../newsPack2'
import type { Project } from '../project'
import { fps, frameCount } from '../timeline'

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function normCoord(lon: number, lat: number): Coordinate {
  return [Number(clamp(wrapLongitude(lon), -180, 180).toFixed(5)), Number(clamp(lat, -89.9, 89.9).toFixed(5))]
}

function downsample(points: Coordinate[], maxCount: number): Coordinate[] {
  if (points.length <= maxCount) return points
  const out: Coordinate[] = []
  for (let i = 0; i < maxCount; i += 1) {
    const idx = Math.min(points.length - 1, Math.round(i * (points.length - 1) / (maxCount - 1)))
    out.push(points[idx])
  }
  return out
}

function cleanPolygonRing(raw: number[][]): Coordinate[] | undefined {
  const coords: Coordinate[] = []
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2 || typeof pt[0] !== 'number' || typeof pt[1] !== 'number') continue
    if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue
    coords.push(normCoord(pt[0], pt[1]))
  }
  if (coords.length > 3 && coords[0][0] === coords.at(-1)![0] && coords[0][1] === coords.at(-1)![1]) {
    coords.pop()
  }
  if (coords.length < 3) return undefined
  return downsample(coords, maxZonePoints)
}

function cleanLine(raw: number[][]): Coordinate[] | undefined {
  const coords: Coordinate[] = []
  for (const pt of raw) {
    if (!Array.isArray(pt) || pt.length < 2 || typeof pt[0] !== 'number' || typeof pt[1] !== 'number') continue
    if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue
    const next = normCoord(pt[0], pt[1])
    const prev = coords.at(-1)
    if (prev && prev[0] === next[0] && prev[1] === next[1]) continue
    coords.push(next)
  }
  if (coords.length < 2) return undefined
  const sampled = downsample(coords, maxArrowPoints)
  return arrowPathError(sampled) ? undefined : sampled
}

function extractPalette(project: Project) {
  return project.editorial.neutralDefaults
    ? { fill: '#f2b84b', border: '#f2b84b', arrow: '#f2b84b', strike: '#f2b84b' }
    : { fill: '#e04f4f', border: '#ff8a80', arrow: '#e04f4f', strike: '#e04f4f' }
}

function makeZone(
  name: string,
  ring: Coordinate[],
  project: Project,
  atFrame: number,
  source: string,
  asOf: string,
): ControlZone {
  const palette = extractPalette(project)
  const total = frameCount(project)
  const startFrame = clamp(atFrame, 0, total - 1)
  return {
    id: 'zone-' + crypto.randomUUID(),
    name: name.slice(0, 64) || 'Imported zone',
    ring,
    fill: palette.fill,
    opacity: 0.28,
    border: palette.border,
    hatch: 'diagonal',
    frontLine: 'jagged',
    start: { kind: 'time', frame: startFrame },
    length: Math.max(1, total - startFrame),
    morphDelay: Math.round(fps * 0.5),
    morphDuration: Math.min(fps * 3, Math.max(1, total - startFrame)),
    source: source.slice(0, 120),
    asOf: asOf.slice(0, 24),
  }
}

function makeArrow(name: string, path: Coordinate[], project: Project, atFrame: number): AttackArrow {
  const palette = extractPalette(project)
  const total = frameCount(project)
  const startFrame = clamp(atFrame, 0, total - 1)
  const drawLength = Math.min(Math.round(fps * 1.8), Math.max(1, total - startFrame))
  return {
    id: 'arrow-' + crypto.randomUUID(),
    name: name.slice(0, 64) || 'Imported path',
    path,
    color: palette.arrow,
    style: 'solid',
    width: 24,
    taper: true,
    start: { kind: 'time', frame: startFrame },
    drawLength,
    holdLength: Math.max(0, total - startFrame - drawLength),
    easing: 'inOut',
  }
}

function makeStrike(name: string, points: Coordinate[], project: Project, atFrame: number): StrikeMarker {
  const palette = extractPalette(project)
  const total = frameCount(project)
  const startFrame = clamp(atFrame, 0, total - 1)
  return {
    id: 'strike-' + crypto.randomUUID(),
    name: name.slice(0, 64) || 'Imported points',
    points: points.slice(0, maxStrikePoints),
    color: palette.strike,
    size: 46,
    rings: 3,
    icon: 'burst',
    start: { kind: 'time', frame: startFrame },
    duration: Math.round(fps * 1.4),
    stagger: points.length > 1 ? 6 : 0,
    linger: true,
  }
}

function parseCoordText(text: string): number[][] {
  return text.trim().split(/\s+/).flatMap(token => {
    const parts = token.split(',').map(Number)
    return parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]) ? [[parts[0], parts[1]]] : []
  })
}

function parseKmlFeatures(text: string) {
  const features: { name: string, source: string, polygons: number[][][], lines: number[][][], points: Coordinate[] }[] = []
  const placemarks = text.match(/<Placemark\b[\s\S]*?<\/Placemark>/gi) ?? [text]
  for (const block of placemarks) {
    const nameMatch = /<name[^>]*>([\s\S]*?)<\/name>/i.exec(block)
    const name = nameMatch ? nameMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : 'KML feature'
    const polygons: number[][][] = []
    const lines: number[][][] = []
    const points: Coordinate[] = []

    for (const polyMatch of block.matchAll(/<Polygon\b[\s\S]*?<\/Polygon>/gi)) {
      const coordMatch = /<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i.exec(polyMatch[0])
      if (coordMatch) polygons.push(parseCoordText(coordMatch[1]))
    }
    for (const lineMatch of block.matchAll(/<LineString\b[\s\S]*?<\/LineString>/gi)) {
      const coordMatch = /<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i.exec(lineMatch[0])
      if (coordMatch) lines.push(parseCoordText(coordMatch[1]))
    }
    for (const ptMatch of block.matchAll(/<Point\b[\s\S]*?<\/Point>/gi)) {
      const coordMatch = /<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i.exec(ptMatch[0])
      if (coordMatch) {
        const parsed = parseCoordText(coordMatch[1])
        if (parsed[0]) points.push(normCoord(parsed[0][0], parsed[0][1]))
      }
    }
    features.push({ name, source: '', polygons, lines, points })
  }
  return features
}

function parseCsvRow(line: string) {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i += 1 }
      else quoted = !quoted
    } else if (ch === ',' && !quoted) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

export function importGeoData(
  fileName: string,
  text: string,
  project: Project,
  atFrame: number,
): { project: Project, summary: string } {
  const lower = fileName.toLowerCase()
  const zones = [...project.zones]
  const arrows = [...project.arrows]
  const strikes = [...project.strikes]
  let addedZones = 0
  let addedArrows = 0
  let addedStrikes = 0

  if (lower.endsWith('.csv')) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    if (lines.length < 2) throw new Error('CSV needs a header row and at least one coordinate row.')
    const headers = parseCsvRow(lines[0]).map(h => h.toLowerCase())
    const latCol = headers.findIndex(h => h === 'lat' || h === 'latitude')
    const lonCol = headers.findIndex(h => h === 'lon' || h === 'lng' || h === 'longitude')
    const labelCol = headers.findIndex(h => h === 'label' || h === 'name' || h === 'title')
    const timeCol = headers.findIndex(h => h === 'time' || h === 'seconds' || h === 'frame')
    if (latCol === -1 || lonCol === -1) {
      throw new Error('CSV must include lat/latitude and lon/longitude columns.')
    }

    const total = frameCount(project)
    const grouped: { frame: number, label: string, coord: Coordinate }[] = []
    for (const rawLine of lines.slice(1)) {
      const cols = parseCsvRow(rawLine)
      const lat = Number(cols[latCol])
      const lon = Number(cols[lonCol])
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
      let frame = clamp(atFrame, 0, total - 1)
      if (timeCol !== -1 && cols[timeCol]) {
        const val = Number(cols[timeCol])
        if (Number.isFinite(val)) {
          frame = clamp(headers[timeCol] === 'frame' ? Math.round(val) : Math.round(val * fps), 0, total - 1)
        }
      }
      grouped.push({
        frame,
        label: (labelCol !== -1 && cols[labelCol]) || fileName.replace(/\.csv$/i, ''),
        coord: normCoord(lon, lat),
      })
    }
    if (!grouped.length) throw new Error('No valid lat/lon coordinates were found in the CSV.')

    // If many rows share a frame or no time column is provided, pack up to 40 per StrikeMarker
    const byFrame = new Map<number, { label: string, coords: Coordinate[] }>()
    for (const row of grouped) {
      const bucket = byFrame.get(row.frame)
      if (!bucket) byFrame.set(row.frame, { label: row.label, coords: [row.coord] })
      else bucket.coords.push(row.coord)
    }
    for (const [frame, bucket] of byFrame.entries()) {
      for (let i = 0; i < bucket.coords.length; i += maxStrikePoints) {
        if (strikes.length >= maxStrikeMarkers) break
        const slice = bucket.coords.slice(i, i + maxStrikePoints)
        strikes.push(makeStrike(bucket.label, slice, project, frame))
        addedStrikes += 1
      }
    }
  } else if (lower.endsWith('.kml')) {
    const features = parseKmlFeatures(text)
    const loosePoints: Coordinate[] = []
    for (const f of features) {
      for (const poly of f.polygons) {
        if (zones.length >= maxControlZones) break
        const ring = cleanPolygonRing(poly)
        if (ring) { zones.push(makeZone(f.name, ring, project, atFrame, fileName, '')); addedZones += 1 }
      }
      for (const line of f.lines) {
        if (arrows.length >= maxAttackArrows) break
        const path = cleanLine(line)
        if (path) { arrows.push(makeArrow(f.name, path, project, atFrame)); addedArrows += 1 }
      }
      loosePoints.push(...f.points)
    }
    for (let i = 0; i < loosePoints.length; i += maxStrikePoints) {
      if (strikes.length >= maxStrikeMarkers) break
      strikes.push(makeStrike(fileName.replace(/\.kml$/i, ''), loosePoints.slice(i, i + maxStrikePoints), project, atFrame))
      addedStrikes += 1
    }
  } else {
    const parsed: unknown = JSON.parse(text)
    const features = (typeof parsed === 'object' && parsed !== null && (parsed as Record<string, unknown>).type === 'FeatureCollection'
      && Array.isArray((parsed as Record<string, unknown>).features))
      ? ((parsed as Record<string, unknown>).features as unknown[])
      : (typeof parsed === 'object' && parsed !== null && (parsed as Record<string, unknown>).type === 'Feature')
        ? [parsed]
        : (typeof parsed === 'object' && parsed !== null && typeof (parsed as Record<string, unknown>).type === 'string')
          ? [{ type: 'Feature', properties: {}, geometry: parsed }]
          : []
    if (!features.length) throw new Error('Choose a valid GeoJSON Feature or FeatureCollection.')

    const loosePoints: Coordinate[] = []
    let fallbackName = fileName.replace(/\.(geo)?json$/i, '')

    for (const rawFeature of features) {
      if (typeof rawFeature !== 'object' || rawFeature === null) continue
      const feature = rawFeature as Record<string, unknown>
      const props = (typeof feature.properties === 'object' && feature.properties !== null ? feature.properties : {}) as Record<string, unknown>
      const geom = feature.geometry as Record<string, unknown> | undefined
      if (!geom || typeof geom.type !== 'string') continue
      const name = typeof props.name === 'string' && props.name.trim() ? props.name.trim()
        : typeof props.title === 'string' && props.title.trim() ? props.title.trim() : fallbackName
      const source = typeof props.source === 'string' ? props.source.trim() : fileName
      const asOf = typeof props.asOf === 'string' ? props.asOf.trim()
        : typeof props.date === 'string' ? props.date.trim() : ''

      if (geom.type === 'Polygon' && Array.isArray(geom.coordinates)) {
        const ring = cleanPolygonRing((geom.coordinates as number[][][])[0] ?? [])
        if (ring && zones.length < maxControlZones) {
          zones.push(makeZone(name, ring, project, atFrame, source, asOf))
          addedZones += 1
        }
      } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
        for (const poly of geom.coordinates as number[][][][]) {
          const ring = cleanPolygonRing(poly[0] ?? [])
          if (ring && zones.length < maxControlZones) {
            zones.push(makeZone(name, ring, project, atFrame, source, asOf))
            addedZones += 1
          }
        }
      } else if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
        const path = cleanLine(geom.coordinates as number[][])
        if (path && arrows.length < maxAttackArrows) {
          arrows.push(makeArrow(name, path, project, atFrame))
          addedArrows += 1
        }
      } else if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
        for (const line of geom.coordinates as number[][][]) {
          const path = cleanLine(line)
          if (path && arrows.length < maxAttackArrows) {
            arrows.push(makeArrow(name, path, project, atFrame))
            addedArrows += 1
          }
        }
      } else if (geom.type === 'Point' && Array.isArray(geom.coordinates)) {
        const c = geom.coordinates as number[]
        if (c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
          loosePoints.push(normCoord(c[0], c[1]))
          fallbackName = name
        }
      } else if (geom.type === 'MultiPoint' && Array.isArray(geom.coordinates)) {
        for (const c of geom.coordinates as number[][]) {
          if (Array.isArray(c) && c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
            loosePoints.push(normCoord(c[0], c[1]))
          }
        }
      }
    }
    for (let i = 0; i < loosePoints.length; i += maxStrikePoints) {
      if (strikes.length >= maxStrikeMarkers) break
      strikes.push(makeStrike(fallbackName, loosePoints.slice(i, i + maxStrikePoints), project, atFrame))
      addedStrikes += 1
    }
  }

  const parts: string[] = []
  if (addedZones) parts.push(`${addedZones} control ${addedZones === 1 ? 'zone' : 'zones'}`)
  if (addedArrows) parts.push(`${addedArrows} advance ${addedArrows === 1 ? 'arrow' : 'arrows'}`)
  if (addedStrikes) parts.push(`${addedStrikes} strike ${addedStrikes === 1 ? 'layer' : 'layers'}`)
  if (!parts.length) throw new Error('No supported polygons, lines, or points could be imported.')

  return {
    project: { ...project, zones, arrows, strikes },
    summary: `Imported ${parts.join(', ')}.`,
  }
}
