import { easeProgress } from '../cameraTrack'
import {
  formatRangeLabel, geodesicCircle, interpolateZoneRing, rangeRingRange, unitAffiliations, unitRange, zoneRange,
  type UnitAffiliation, type UnitSymbolKind,
} from '../newsPack2'
import { fps } from '../timeline'
import type { Project } from '../project'
import type { MapProjection } from './geography'

type Pt = { x: number, y: number }

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function drawJaggedPerimeter(context: CanvasRenderingContext2D, pts: Pt[], stepPx: number, toothHeight: number) {
  if (pts.length < 3) return
  context.beginPath()
  context.moveTo(pts[0].x, pts[0].y)
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy)
    if (len < 1) continue
    const ux = dx / len
    const uy = dy / len
    const nx = -uy
    const ny = ux
    const count = Math.max(1, Math.floor(len / stepPx))
    for (let s = 0; s < count; s += 1) {
      const tMid = (s + 0.5) / count
      const tEnd = (s + 1) / count
      const mx = a.x + dx * tMid + nx * toothHeight
      const my = a.y + dy * tMid + ny * toothHeight
      const ex = a.x + dx * tEnd
      const ey = a.y + dy * tEnd
      context.lineTo(mx, my)
      context.lineTo(ex, ey)
    }
  }
  context.closePath()
}

export function drawControlZones(context: CanvasRenderingContext2D, project: Project, frame: number, projectPoint: MapProjection) {
  const { width, height } = context.canvas
  const scale = Math.min(width, height) / 1080

  for (const zone of project.zones) {
    const range = zoneRange(project, zone)
    if (!range || frame < range.start || frame >= range.end) continue

    const rawMorph = clamp((frame - range.start - zone.morphDelay) / Math.max(1, zone.morphDuration), 0, 1)
    const morphT = easeProgress(rawMorph, 'inOut')
    const coords = interpolateZoneRing(zone.ring, zone.morphRing, morphT)

    const pts: Pt[] = []
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const [lon, lat] of coords) {
      const pt = projectPoint(lon, lat)
      if (!pt) continue
      const prev = pts.at(-1)
      if (prev && Math.abs(pt.x - prev.x) > width * 0.65) continue
      pts.push({ x: pt.x, y: pt.y })
      minX = Math.min(minX, pt.x)
      maxX = Math.max(maxX, pt.x)
      minY = Math.min(minY, pt.y)
      maxY = Math.max(maxY, pt.y)
    }
    if (pts.length < 3 || maxX < -50 || minX > width + 50 || maxY < -50 || minY > height + 50) continue

    context.save()
    context.beginPath()
    context.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y)
    context.closePath()

    if (zone.opacity > 0) {
      context.fillStyle = zone.fill
      context.globalAlpha = zone.opacity
      context.fill()
    }

    if (zone.hatch !== 'none') {
      context.save()
      context.clip()
      context.strokeStyle = zone.border
      context.lineWidth = Math.max(1.2, 2 * scale)
      context.globalAlpha = Math.min(0.85, zone.opacity + 0.25)
      const step = Math.max(10, 16 * scale)
      const diagH = maxY - minY
      context.beginPath()
      for (let x = minX - diagH; x <= maxX + diagH; x += step) {
        context.moveTo(x, minY)
        context.lineTo(x + diagH, maxY)
        if (zone.hatch === 'cross') {
          context.moveTo(x + diagH, minY)
          context.lineTo(x, maxY)
        }
      }
      context.stroke()
      context.restore()
    }

    context.globalAlpha = 0.95
    context.strokeStyle = zone.border
    context.lineWidth = Math.max(2, 3 * scale)
    context.lineJoin = 'round'
    context.lineCap = 'round'
    if (zone.frontLine === 'jagged') {
      drawJaggedPerimeter(context, pts, Math.max(10, 16 * scale), Math.max(4, 5.5 * scale))
      context.stroke()
    } else {
      if (zone.frontLine === 'dashed') context.setLineDash([12 * scale, 8 * scale])
      context.stroke()
      context.setLineDash([])
    }
    context.restore()
  }
}

export function drawRangeRings(context: CanvasRenderingContext2D, project: Project, frame: number, projectPoint: MapProjection) {
  const { width, height } = context.canvas
  const scale = Math.min(width, height) / 1080

  for (const ring of project.rangeRings) {
    const range = rangeRingRange(project, ring)
    if (!range || frame < range.start || frame >= range.end) continue

    const coords = geodesicCircle(ring.center, ring.radiusKm, 64)
    const runs: Pt[][] = [[]]
    for (const [lon, lat] of coords) {
      const pt = projectPoint(lon, lat)
      if (!pt) {
        if (runs.at(-1)!.length) runs.push([])
        continue
      }
      const cur = runs.at(-1)!
      const prev = cur.at(-1)
      if (prev && Math.abs(pt.x - prev.x) > width * 0.55) {
        runs.push([{ x: pt.x, y: pt.y }])
      } else {
        cur.push({ x: pt.x, y: pt.y })
      }
    }

    const centerPt = projectPoint(ring.center[0], ring.center[1])

    context.save()
    for (const pts of runs) {
      if (pts.length < 3) continue
      context.beginPath()
      context.moveTo(pts[0].x, pts[0].y)
      for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y)
      if (runs.length === 1) context.closePath()

      if (ring.fillOpacity > 0 && runs.length === 1) {
        context.fillStyle = ring.color
        context.globalAlpha = ring.fillOpacity
        context.fill()
      }

      if (ring.sweep && centerPt && runs.length === 1) {
        context.save()
        context.clip()
        const maxR = pts.reduce((m, p) => Math.max(m, Math.hypot(p.x - centerPt.x, p.y - centerPt.y)), 0)
        const angle = ((frame - range.start) / fps) * Math.PI * 0.75 - Math.PI / 2
        const wedge = Math.PI * 0.28
        context.fillStyle = ring.color
        context.globalAlpha = Math.min(0.32, ring.fillOpacity + 0.16)
        context.beginPath()
        context.moveTo(centerPt.x, centerPt.y)
        context.arc(centerPt.x, centerPt.y, maxR * 1.1, angle - wedge, angle)
        context.closePath()
        context.fill()

        context.globalAlpha = 0.85
        context.strokeStyle = ring.color
        context.lineWidth = Math.max(1.5, 2 * scale)
        context.beginPath()
        context.moveTo(centerPt.x, centerPt.y)
        context.lineTo(centerPt.x + Math.cos(angle) * maxR * 1.1, centerPt.y + Math.sin(angle) * maxR * 1.1)
        context.stroke()
        context.restore()
      }

      context.globalAlpha = 0.92
      context.strokeStyle = ring.color
      context.lineWidth = Math.max(2, 2.5 * scale)
      context.setLineDash([10 * scale, 6 * scale])
      context.stroke()
      context.setLineDash([])
    }

    if (centerPt) {
      context.globalAlpha = 0.95
      context.fillStyle = ring.color
      context.strokeStyle = '#07111ccc'
      context.lineWidth = Math.max(1.5, 2 * scale)
      context.beginPath()
      context.arc(centerPt.x, centerPt.y, Math.max(4, 5 * scale), 0, Math.PI * 2)
      context.fill()
      context.stroke()
    }

    if (ring.showLabel) {
      const topPt = runs.flat().reduce<Pt | undefined>((best, p) => (!best || p.y < best.y) ? p : best, undefined)
      if (topPt && topPt.x > 0 && topPt.x < width && topPt.y > 0 && topPt.y < height) {
        const text = formatRangeLabel(ring)
        const fontSize = Math.round(16 * scale)
        context.font = `700 ${fontSize}px system-ui`
        const padX = Math.round(10 * scale)
        const boxW = context.measureText(text).width + padX * 2
        const boxH = Math.round(fontSize * 1.65)
        const bx = clamp(topPt.x - boxW / 2, 10, width - boxW - 10)
        const by = clamp(topPt.y - boxH - 8 * scale, 10, height - boxH - 10)

        context.globalAlpha = 0.94
        context.fillStyle = 'rgba(8, 17, 29, 0.90)'
        context.strokeStyle = ring.color
        context.lineWidth = Math.max(1, 1.5 * scale)
        context.beginPath()
        context.roundRect(bx, by, boxW, boxH, 6 * scale)
        context.fill()
        context.stroke()

        context.fillStyle = '#f2f7fc'
        context.fillText(text, bx + padX, by + boxH * 0.72)
      }
    }
    context.restore()
  }
}

function drawAffiliationFrame(context: CanvasRenderingContext2D, frame: UnitAffiliation, size: number, borderColor: string, scale: number) {
  const shape = unitAffiliations[frame].frame
  context.fillStyle = 'rgba(10, 20, 32, 0.92)'
  context.strokeStyle = borderColor
  context.lineWidth = Math.max(2, 2.8 * scale)

  context.beginPath()
  if (shape === 'rect') {
    const w = size * 1.38
    const h = size
    context.roundRect(-w / 2, -h / 2, w, h, 4 * scale)
  } else if (shape === 'square') {
    context.roundRect(-size / 2, -size / 2, size, size, 4 * scale)
  } else if (shape === 'diamond') {
    const r = size * 0.72
    context.moveTo(0, -r)
    context.lineTo(r, 0)
    context.lineTo(0, r)
    context.lineTo(-r, 0)
    context.closePath()
  } else {
    // Unknown quatrefoil
    const r = size * 0.42
    context.arc(0, -r * 0.55, r, Math.PI, 0)
    context.arc(r * 0.55, 0, r, -Math.PI / 2, Math.PI / 2)
    context.arc(0, r * 0.55, r, 0, Math.PI)
    context.arc(-r * 0.55, 0, r, Math.PI / 2, -Math.PI / 2)
    context.closePath()
  }
  context.fill()
  context.stroke()
}

function drawUnitGlyph(context: CanvasRenderingContext2D, symbol: UnitSymbolKind, size: number, scale: number) {
  const r = size * 0.34
  context.strokeStyle = '#eef6ff'
  context.fillStyle = '#eef6ff'
  context.lineWidth = Math.max(1.6, 2.2 * scale)
  context.lineCap = 'round'
  context.lineJoin = 'round'

  switch (symbol) {
    case 'infantry':
      context.beginPath()
      context.moveTo(-r * 1.15, -r * 0.78)
      context.lineTo(r * 1.15, r * 0.78)
      context.moveTo(r * 1.15, -r * 0.78)
      context.lineTo(-r * 1.15, r * 0.78)
      context.stroke()
      break
    case 'armor':
      context.beginPath()
      context.ellipse(0, 0, r * 1.05, r * 0.55, 0, 0, Math.PI * 2)
      context.stroke()
      break
    case 'artillery':
      context.beginPath()
      context.arc(0, 0, Math.max(3, r * 0.42), 0, Math.PI * 2)
      context.fill()
      break
    case 'air':
      context.beginPath()
      context.moveTo(-r, -r * 0.45)
      context.lineTo(r, r * 0.45)
      context.lineTo(r, -r * 0.45)
      context.lineTo(-r, r * 0.45)
      context.closePath()
      context.fill()
      break
    case 'naval':
      context.beginPath()
      context.moveTo(0, -r * 0.75)
      context.lineTo(0, r * 0.65)
      context.moveTo(-r * 0.55, -r * 0.3)
      context.lineTo(r * 0.55, -r * 0.3)
      context.moveTo(-r * 0.65, r * 0.25)
      context.quadraticCurveTo(0, r * 0.95, r * 0.65, r * 0.25)
      context.stroke()
      break
    case 'hq':
      context.beginPath()
      context.moveTo(-r * 0.45, r * 0.75)
      context.lineTo(-r * 0.45, -r * 0.75)
      context.lineTo(r * 0.75, -r * 0.35)
      context.lineTo(-r * 0.45, 0.05 * r)
      context.stroke()
      break
    case 'drone':
      context.beginPath()
      context.moveTo(-r, -r * 0.35)
      context.lineTo(0, r * 0.45)
      context.lineTo(r, -r * 0.35)
      context.lineTo(0, -r * 0.05)
      context.closePath()
      context.fill()
      break
  }
}

export function drawUnitSymbols(context: CanvasRenderingContext2D, project: Project, frame: number, projectPoint: MapProjection) {
  const { width, height } = context.canvas
  const scale = Math.min(width, height) / 1080

  for (const unit of project.units) {
    const range = unitRange(project, unit)
    if (!range || frame < range.start || frame >= range.end) continue

    const pt = projectPoint(unit.position[0], unit.position[1])
    if (!pt || pt.x < -80 || pt.x > width + 80 || pt.y < -80 || pt.y > height + 80) continue

    const size = Math.max(18, unit.size * scale)
    const aff = unitAffiliations[unit.affiliation]

    context.save()
    context.translate(pt.x, pt.y)
    drawAffiliationFrame(context, unit.affiliation, size, aff.color, scale)
    drawUnitGlyph(context, unit.symbol, size, scale)
    context.restore()

    if (unit.showLabel) {
      context.save()
      const fontSize = Math.round(14 * scale)
      context.font = `650 ${fontSize}px system-ui`
      const padX = Math.round(7 * scale)
      const labelW = context.measureText(unit.name).width + padX * 2
      const labelH = Math.round(fontSize * 1.55)
      const lx = clamp(pt.x - labelW / 2, 6, width - labelW - 6)
      const ly = clamp(pt.y + size * 0.78, 6, height - labelH - 6)

      context.fillStyle = 'rgba(8, 17, 29, 0.88)'
      context.strokeStyle = 'rgba(170, 200, 225, 0.28)'
      context.lineWidth = 1
      context.beginPath()
      context.roundRect(lx, ly, labelW, labelH, 4 * scale)
      context.fill()
      context.stroke()

      context.fillStyle = '#edf4fc'
      context.fillText(unit.name, lx + padX, ly + labelH * 0.74)
      context.restore()
    }
  }
}
