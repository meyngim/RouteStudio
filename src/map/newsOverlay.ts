import { easeProgress } from '../cameraTrack'
import {
  arrowRange, overlayOpacity, overlayRange, strikeRange,
  type AttackArrow, type LegendShape, type NewsOverlay, type OverlayPosition, type StrikeMarker,
} from '../newsLayers'
import type { Project } from '../project'
import { frameCount } from '../timeline'
import { wrapLongitude, type Coordinate, type MapProjection } from './geography'

type Point = { x: number, y: number }

const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'] as const

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (
    (2 * p1)
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  )
}

function sampleGeographicSpline(path: Coordinate[], stepsPerSegment = 14): Coordinate[] {
  if (path.length < 2) return path
  const unwrapped: Coordinate[] = [path[0]]
  for (let i = 1; i < path.length; i++) {
    const prev = unwrapped[i - 1]
    unwrapped.push([prev[0] + wrapLongitude(path[i][0] - prev[0]), path[i][1]])
  }
  const result: Coordinate[] = []
  for (let i = 0; i < unwrapped.length - 1; i++) {
    const p0 = unwrapped[Math.max(0, i - 1)]
    const p1 = unwrapped[i]
    const p2 = unwrapped[i + 1]
    const p3 = unwrapped[Math.min(unwrapped.length - 1, i + 2)]
    const startStep = i === 0 ? 0 : 1
    for (let s = startStep; s <= stepsPerSegment; s++) {
      const t = s / stepsPerSegment
      const lon = wrapLongitude(catmullRom(p0[0], p1[0], p2[0], p3[0], t))
      const lat = clamp(catmullRom(p0[1], p1[1], p2[1], p3[1], t), -89.9, 89.9)
      result.push([lon, lat])
    }
  }
  return result
}

function slicePolyline(points: Point[], progress: number): Point[] {
  if (points.length < 2 || progress <= 0) return []
  if (progress >= 1) return points
  const cumulative = [0]
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
    cumulative.push(total)
  }
  if (total < 1) return []
  const target = total * progress
  const sliced: Point[] = [points[0]]
  for (let i = 1; i < points.length; i++) {
    if (cumulative[i] <= target) {
      sliced.push(points[i])
      continue
    }
    const segLen = cumulative[i] - cumulative[i - 1]
    const t = segLen > 0 ? (target - cumulative[i - 1]) / segLen : 0
    sliced.push({
      x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
      y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
    })
    break
  }
  return sliced
}

function polylineNormals(points: Point[]) {
  const cumulative = [0]
  let total = 0
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y)
    cumulative.push(total)
  }
  const normals = points.map((pt, idx) => {
    const prev = points[Math.max(0, idx - 1)]
    const next = points[Math.min(points.length - 1, idx + 1)]
    const dx = next.x - prev.x
    const dy = next.y - prev.y
    const len = Math.hypot(dx, dy) || 1
    return { nx: -dy / len, ny: dx / len, dist: cumulative[idx] }
  })
  return { normals, total }
}

function trimFromTip(points: Point[], trimLength: number): { shaft: Point[], neck: Point, tip: Point, angle: number } | undefined {
  if (points.length < 2) return undefined
  const tip = points[points.length - 1]
  let remaining = trimLength
  for (let i = points.length - 1; i > 0; i--) {
    const a = points[i - 1]
    const b = points[i]
    const segLen = Math.hypot(b.x - a.x, b.y - a.y)
    if (segLen >= remaining && segLen > 0) {
      const t = (segLen - remaining) / segLen
      const neck = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      const angle = Math.atan2(tip.y - neck.y, tip.x - neck.x)
      return { shaft: [...points.slice(0, i), neck], neck, tip, angle }
    }
    remaining -= segLen
  }
  const start = points[0]
  const angle = Math.atan2(tip.y - start.y, tip.x - start.x)
  return { shaft: [start], neck: start, tip, angle }
}

function drawArrowHead(context: CanvasRenderingContext2D, tip: Point, angle: number, headLength: number, headHalfWidth: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const baseX = tip.x - cos * headLength
  const baseY = tip.y - sin * headLength
  const insetX = tip.x - cos * headLength * 0.78
  const insetY = tip.y - sin * headLength * 0.78
  const perpX = -sin
  const perpY = cos

  context.beginPath()
  context.moveTo(tip.x, tip.y)
  context.lineTo(baseX + perpX * headHalfWidth, baseY + perpY * headHalfWidth)
  context.lineTo(insetX, insetY)
  context.lineTo(baseX - perpX * headHalfWidth, baseY - perpY * headHalfWidth)
  context.closePath()
}

function drawSingleArrow(context: CanvasRenderingContext2D, arrow: AttackArrow, points: Point[], progress: number, opacity: number, scale: number) {
  const sliced = slicePolyline(points, progress)
  if (sliced.length < 2) return
  let length = 0
  for (let i = 1; i < sliced.length; i++) {
    length += Math.hypot(sliced[i].x - sliced[i - 1].x, sliced[i].y - sliced[i - 1].y)
  }
  if (length < 4) return

  const width = arrow.width * scale
  const headLength = Math.min(length * 0.55, width * 1.45)
  const headHalfWidth = width * 0.92
  const trimmed = trimFromTip(sliced, headLength * 0.78)
  if (!trimmed) return

  context.save()
  context.globalAlpha = opacity
  context.lineJoin = 'round'
  context.lineCap = 'round'
  const borderWidth = Math.max(2.5, width * 0.16)

  if (arrow.style === 'dashed' || trimmed.shaft.length < 2) {
    if (trimmed.shaft.length >= 2) {
      const strokeW = width * 0.68
      context.setLineDash([width * 1.1, width * 0.75])
      context.beginPath()
      context.moveTo(trimmed.shaft[0].x, trimmed.shaft[0].y)
      for (let i = 1; i < trimmed.shaft.length; i++) {
        context.lineTo(trimmed.shaft[i].x, trimmed.shaft[i].y)
      }
      context.strokeStyle = '#07111ccc'
      context.lineWidth = strokeW + borderWidth * 2
      context.stroke()
      context.strokeStyle = arrow.color
      context.lineWidth = strokeW
      context.stroke()
      context.setLineDash([])
    }
    drawArrowHead(context, trimmed.tip, trimmed.angle, headLength, headHalfWidth)
    context.fillStyle = arrow.color
    context.strokeStyle = '#07111ccc'
    context.lineWidth = borderWidth
    context.stroke()
    context.fill()
    context.restore()
    return
  }

  // Unified solid tapered (or uniform) polygon + head outline
  const { normals, total } = polylineNormals(trimmed.shaft)
  const tailFactor = arrow.taper ? 0.16 : 0.5
  const neckFactor = 0.5
  const leftSide: Point[] = []
  const rightSide: Point[] = []
  for (let i = 0; i < trimmed.shaft.length; i++) {
    const t = total > 0 ? normals[i].dist / total : 1
    const half = width * (tailFactor + (neckFactor - tailFactor) * t)
    leftSide.push({
      x: trimmed.shaft[i].x + normals[i].nx * half,
      y: trimmed.shaft[i].y + normals[i].ny * half,
    })
    rightSide.push({
      x: trimmed.shaft[i].x - normals[i].nx * half,
      y: trimmed.shaft[i].y - normals[i].ny * half,
    })
  }

  const cos = Math.cos(trimmed.angle)
  const sin = Math.sin(trimmed.angle)
  const barbBaseX = trimmed.tip.x - cos * headLength
  const barbBaseY = trimmed.tip.y - sin * headLength
  const perpX = -sin
  const perpY = cos

  context.beginPath()
  context.moveTo(leftSide[0].x, leftSide[0].y)
  for (let i = 1; i < leftSide.length; i++) context.lineTo(leftSide[i].x, leftSide[i].y)
  context.lineTo(barbBaseX + perpX * headHalfWidth, barbBaseY + perpY * headHalfWidth)
  context.lineTo(trimmed.tip.x, trimmed.tip.y)
  context.lineTo(barbBaseX - perpX * headHalfWidth, barbBaseY - perpY * headHalfWidth)
  for (let i = rightSide.length - 1; i >= 0; i--) context.lineTo(rightSide[i].x, rightSide[i].y)
  context.closePath()

  context.fillStyle = arrow.color
  context.strokeStyle = '#07111ccc'
  context.lineWidth = borderWidth
  context.stroke()
  context.fill()
  context.restore()
}

export function drawAttackArrows(context: CanvasRenderingContext2D, project: Project, frame: number, projectPoint: MapProjection) {
  const { width, height } = context.canvas
  const totalFrames = frameCount(project)
  const scale = Math.min(width, height) / 1080

  for (const arrow of project.arrows) {
    const range = arrowRange(project, arrow)
    if (!range || frame < range.start || frame >= range.end) continue
    const rawProgress = clamp((frame - range.start) / Math.max(1, arrow.drawLength), 0, 1)
    const progress = easeProgress(rawProgress, arrow.easing)
    if (progress <= 0) continue

    let opacity = 1
    if (range.end < totalFrames && frame >= range.end - 8) {
      opacity = clamp((range.end - frame) / 8, 0, 1)
    }

    const sampled = sampleGeographicSpline(arrow.path)
    const projected: Point[] = []
    for (const [lon, lat] of sampled) {
      const pt = projectPoint(lon, lat)
      if (!pt) continue
      const prev = projected.at(-1)
      if (prev && Math.abs(pt.x - prev.x) > width * 0.55) {
        if (projected.length >= 2) drawSingleArrow(context, arrow, projected, progress, opacity, scale)
        projected.length = 0
      }
      projected.push({ x: pt.x, y: pt.y })
    }
    if (projected.length >= 2) {
      drawSingleArrow(context, arrow, projected, progress, opacity, scale)
    }
  }
}

function drawStarburst(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  context.beginPath()
  const spikes = 8
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.42
    const a = (i * Math.PI) / spikes - Math.PI / 2
    const px = x + Math.cos(a) * r
    const py = y + Math.sin(a) * r
    context[i === 0 ? 'moveTo' : 'lineTo'](px, py)
  }
  context.closePath()
  context.fillStyle = color
  context.strokeStyle = '#07111cee'
  context.lineWidth = Math.max(1.8, radius * 0.18)
  context.stroke()
  context.fill()
}

function drawCrosshair(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  context.strokeStyle = '#07111cee'
  context.lineWidth = Math.max(3.5, radius * 0.25)
  context.beginPath()
  context.arc(x, y, radius * 0.65, 0, Math.PI * 2)
  context.moveTo(x - radius, y)
  context.lineTo(x + radius, y)
  context.moveTo(x, y - radius)
  context.lineTo(x, y + radius)
  context.stroke()

  context.strokeStyle = color
  context.lineWidth = Math.max(1.8, radius * 0.13)
  context.stroke()
}

function drawSmokeIcon(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, t: number) {
  const drift = Math.min(1, t) * radius * 0.45
  const puffs = [
    { dx: -radius * 0.26, dy: -drift * 0.6, r: radius * 0.45 },
    { dx: radius * 0.24, dy: -drift * 0.9, r: radius * 0.4 },
    { dx: 0, dy: -drift * 1.25, r: radius * 0.5 },
  ]
  for (const puff of puffs) {
    context.beginPath()
    context.arc(x + puff.dx, y + puff.dy, puff.r, 0, Math.PI * 2)
    context.fillStyle = 'rgba(215, 224, 234, 0.72)'
    context.strokeStyle = 'rgba(12, 22, 34, 0.5)'
    context.lineWidth = 1.5
    context.fill()
    context.stroke()
  }
  context.beginPath()
  context.arc(x, y, radius * 0.28, 0, Math.PI * 2)
  context.fillStyle = color
  context.fill()
}

export function drawStrikeMarkers(context: CanvasRenderingContext2D, project: Project, frame: number, projectPoint: MapProjection) {
  const { width, height } = context.canvas
  const scale = Math.min(width, height) / 1080

  for (const strike of project.strikes) {
    const range = strikeRange(project, strike)
    if (!range || frame < range.start || frame >= range.end) continue

    const baseR = Math.max(16, strike.size * scale)
    for (let i = 0; i < strike.points.length; i++) {
      const pointStart = range.start + i * strike.stagger
      if (frame < pointStart) continue
      const [lon, lat] = strike.points[i]
      const pt = projectPoint(lon, lat)
      if (!pt || pt.x < -baseR * 2 || pt.x > width + baseR * 2 || pt.y < -baseR * 2 || pt.y > height + baseR * 2) continue

      const elapsed = frame - pointStart
      const t = elapsed / strike.duration

      context.save()
      if (t <= 1) {
        // Initial flash
        if (t < 0.24) {
          const flashT = 1 - t / 0.24
          const grad = context.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, baseR * 0.95 * (1.2 - flashT * 0.3))
          grad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * flashT})`)
          grad.addColorStop(0.5, strike.color)
          grad.addColorStop(1, 'transparent')
          context.fillStyle = grad
          context.beginPath()
          context.arc(pt.x, pt.y, baseR * 1.1, 0, Math.PI * 2)
          context.fill()
        }

        // Expanding shockwave rings
        const ringSpread = 1 + (strike.rings - 1) * 0.22
        for (let r = 0; r < strike.rings; r++) {
          const phase = t * ringSpread - r * 0.2
          if (phase < 0 || phase > 1) continue
          const eased = 1 - (1 - phase) ** 2
          const radius = baseR * (0.28 + eased * 1.25)
          context.globalAlpha = clamp((1 - phase) ** 1.25, 0, 1) * 0.92
          context.strokeStyle = strike.color
          context.lineWidth = Math.max(2, baseR * 0.085 * (1 - phase * 0.45))
          context.beginPath()
          context.arc(pt.x, pt.y, radius, 0, Math.PI * 2)
          context.stroke()
        }

        // Center icon
        const iconAlpha = clamp(1 - Math.max(0, t - 0.72) / 0.28 * (strike.linger ? 0.3 : 1), 0, 1)
        context.globalAlpha = iconAlpha
        const iconR = baseR * 0.36 * (0.85 + 0.2 * Math.sin(Math.min(1, t * 3) * Math.PI * 0.5))
        if (strike.icon === 'burst') drawStarburst(context, pt.x, pt.y, iconR, strike.color)
        else if (strike.icon === 'crosshair') drawCrosshair(context, pt.x, pt.y, iconR * 1.15, strike.color)
        else if (strike.icon === 'smoke') drawSmokeIcon(context, pt.x, pt.y, iconR * 1.3, strike.color, t)
        else {
          context.fillStyle = strike.color
          context.strokeStyle = '#07111ccc'
          context.lineWidth = 2
          context.beginPath()
          context.arc(pt.x, pt.y, Math.max(4, baseR * 0.14), 0, Math.PI * 2)
          context.fill()
          context.stroke()
        }
      } else if (strike.linger) {
        context.globalAlpha = 0.72
        context.strokeStyle = strike.color
        context.lineWidth = Math.max(1.5, baseR * 0.05)
        context.beginPath()
        context.arc(pt.x, pt.y, baseR * 0.44, 0, Math.PI * 2)
        context.stroke()

        const iconR = baseR * 0.27
        if (strike.icon === 'burst') drawStarburst(context, pt.x, pt.y, iconR, strike.color)
        else if (strike.icon === 'crosshair') drawCrosshair(context, pt.x, pt.y, iconR * 1.15, strike.color)
        else if (strike.icon === 'smoke') drawSmokeIcon(context, pt.x, pt.y, iconR * 1.2, strike.color, 1)
        else {
          context.fillStyle = strike.color
          context.beginPath()
          context.arc(pt.x, pt.y, Math.max(4, baseR * 0.12), 0, Math.PI * 2)
          context.fill()
        }
      }
      context.restore()
    }
  }
}

function interpolateDateLabel(startDate: string, endDate: string, progress: number) {
  const startMs = Date.parse(startDate + 'T00:00:00Z')
  const endMs = Date.parse(endDate + 'T00:00:00Z')
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return startDate
  const current = new Date(Math.round(startMs + (endMs - startMs) * clamp(progress, 0, 1)))
  const mon = months[current.getUTCMonth()]
  const day = String(current.getUTCDate()).padStart(2, '0')
  const year = current.getUTCFullYear()
  return `${mon} ${day}, ${year}`
}

function drawLegendSwatch(context: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, shape: LegendShape) {
  context.save()
  if (shape === 'arrow') {
    context.fillStyle = color
    context.beginPath()
    context.moveTo(x, y + size * 0.35)
    context.lineTo(x + size * 0.58, y + size * 0.35)
    context.lineTo(x + size * 0.58, y + size * 0.12)
    context.lineTo(x + size, y + size * 0.5)
    context.lineTo(x + size * 0.58, y + size * 0.88)
    context.lineTo(x + size * 0.58, y + size * 0.65)
    context.lineTo(x, y + size * 0.65)
    context.closePath()
    context.fill()
  } else if (shape === 'strike') {
    const cx = x + size / 2
    const cy = y + size / 2
    context.strokeStyle = color
    context.lineWidth = Math.max(1.5, size * 0.12)
    context.beginPath()
    context.arc(cx, cy, size * 0.42, 0, Math.PI * 2)
    context.stroke()
    context.fillStyle = color
    context.beginPath()
    context.arc(cx, cy, size * 0.2, 0, Math.PI * 2)
    context.fill()
  } else {
    context.fillStyle = color
    context.beginPath()
    context.roundRect(x, y + size * 0.1, size, size * 0.8, 3)
    context.fill()
  }
  context.restore()
}

export function drawNewsOverlays(context: CanvasRenderingContext2D, project: Project, frame: number) {
  const { width, height } = context.canvas
  const scale = Math.min(width, height) / 1080
  const marginX = Math.round(36 * scale)
  const marginY = Math.round(34 * scale)
  const stackGap = Math.round(12 * scale)
  const offsets: Record<OverlayPosition, number> = {
    'top-left': marginY,
    'top-right': marginY,
    'bottom-left': height - marginY,
    'bottom-right': height - marginY,
  }

  for (const overlay of project.overlays) {
    const range = overlayRange(project, overlay)
    if (!range || frame < range.start || frame >= range.end) continue
    const opacity = overlayOpacity(frame, range.start, range.end, overlay.fade)
    if (opacity <= 0.01) continue

    const isRight = overlay.position.endsWith('right')
    const isBottom = overlay.position.startsWith('bottom')
    const maxCardWidth = Math.min(width - marginX * 2, Math.round(560 * scale))

    context.save()
    context.globalAlpha = opacity
    context.textBaseline = 'alphabetic'

    let cardWidth = 0
    let cardHeight = 0

    if (overlay.kind === 'lowerThird') {
      const titleSize = Math.round(30 * scale)
      const subSize = Math.round(18 * scale)
      const padX = Math.round(22 * scale)
      const padY = Math.round(14 * scale)
      const stripeW = Math.round(6 * scale)
      context.font = `700 ${titleSize}px system-ui`
      const titleW = context.measureText(overlay.title).width
      context.font = `500 ${subSize}px system-ui`
      const subW = overlay.subtitle ? context.measureText(overlay.subtitle).width : 0
      cardWidth = clamp(Math.max(titleW, subW) + padX * 2 + stripeW, Math.round(240 * scale), maxCardWidth)
      cardHeight = overlay.subtitle ? Math.round(padY * 2 + titleSize * 1.15 + subSize * 1.25) : Math.round(padY * 2 + titleSize * 1.15)
      const x = isRight ? width - marginX - cardWidth : marginX
      const y = isBottom ? offsets[overlay.position] - cardHeight : offsets[overlay.position]

      context.fillStyle = 'rgba(8, 17, 29, 0.90)'
      context.strokeStyle = 'rgba(170, 200, 225, 0.24)'
      context.lineWidth = Math.max(1, 1.5 * scale)
      context.beginPath()
      context.roundRect(x, y, cardWidth, cardHeight, 8 * scale)
      context.fill()
      context.stroke()

      context.fillStyle = overlay.accent
      context.beginPath()
      context.roundRect(x, y, stripeW, cardHeight, [8 * scale, 0, 0, 8 * scale])
      context.fill()

      const textX = x + stripeW + padX
      const textMax = cardWidth - stripeW - padX * 1.5
      context.fillStyle = '#f4f8fc'
      context.font = `700 ${titleSize}px system-ui`
      context.fillText(overlay.title, textX, y + padY + titleSize * 0.92, textMax)

      if (overlay.subtitle) {
        context.fillStyle = '#b4c6d8'
        context.font = `500 ${subSize}px system-ui`
        context.fillText(overlay.subtitle, textX, y + padY + titleSize * 1.15 + subSize * 1.05, textMax)
      }
    } else if (overlay.kind === 'dateCounter') {
      const span = Math.max(1, range.end - range.start - 1)
      const t = (frame - range.start) / span
      const formatted = interpolateDateLabel(overlay.startDate, overlay.endDate, t)
      const labelSize = Math.round(14 * scale)
      const dateSize = Math.round(28 * scale)
      const padX = Math.round(18 * scale)
      const padY = Math.round(12 * scale)
      context.font = `700 ${labelSize}px system-ui`
      const lblW = overlay.label ? context.measureText(overlay.label.toUpperCase()).width : 0
      context.font = `700 ${dateSize}px ui-monospace, SFMono-Regular, Menlo, monospace`
      const dateW = context.measureText(formatted).width
      cardWidth = Math.min(maxCardWidth, Math.max(lblW, dateW) + padX * 2)
      cardHeight = overlay.label ? Math.round(padY * 2 + labelSize * 1.2 + dateSize * 1.1) : Math.round(padY * 2 + dateSize * 1.1)
      const x = isRight ? width - marginX - cardWidth : marginX
      const y = isBottom ? offsets[overlay.position] - cardHeight : offsets[overlay.position]

      context.fillStyle = 'rgba(8, 17, 29, 0.90)'
      context.strokeStyle = 'rgba(170, 200, 225, 0.24)'
      context.lineWidth = Math.max(1, 1.5 * scale)
      context.beginPath()
      context.roundRect(x, y, cardWidth, cardHeight, 8 * scale)
      context.fill()
      context.stroke()

      let textTop = y + padY
      if (overlay.label) {
        context.fillStyle = overlay.accent
        context.font = `700 ${labelSize}px system-ui`
        context.fillText(overlay.label.toUpperCase(), x + padX, textTop + labelSize * 0.9, cardWidth - padX * 2)
        textTop += labelSize * 1.25
      }
      context.fillStyle = '#f4f8fc'
      context.font = `700 ${dateSize}px ui-monospace, SFMono-Regular, Menlo, monospace`
      context.fillText(formatted, x + padX, textTop + dateSize * 0.92, cardWidth - padX * 2)
    } else if (overlay.kind === 'legend') {
      const headSize = Math.round(14 * scale)
      const rowSize = Math.round(17 * scale)
      const padX = Math.round(16 * scale)
      const padY = Math.round(12 * scale)
      const iconSize = Math.round(16 * scale)
      const rowGap = Math.round(8 * scale)
      const rowH = Math.round(Math.max(iconSize, rowSize * 1.15))

      context.font = `700 ${headSize}px system-ui`
      let contentW = overlay.title ? context.measureText(overlay.title.toUpperCase()).width : 0
      context.font = `500 ${rowSize}px system-ui`
      for (const entry of overlay.entries) {
        contentW = Math.max(contentW, iconSize + 10 * scale + context.measureText(entry.label).width)
      }
      cardWidth = Math.min(maxCardWidth, Math.round(contentW + padX * 2))
      const headH = overlay.title ? Math.round(headSize * 1.45) : 0
      cardHeight = Math.round(padY * 2 + headH + overlay.entries.length * rowH + Math.max(0, overlay.entries.length - 1) * rowGap)
      const x = isRight ? width - marginX - cardWidth : marginX
      const y = isBottom ? offsets[overlay.position] - cardHeight : offsets[overlay.position]

      context.fillStyle = 'rgba(8, 17, 29, 0.88)'
      context.strokeStyle = 'rgba(170, 200, 225, 0.24)'
      context.lineWidth = Math.max(1, 1.5 * scale)
      context.beginPath()
      context.roundRect(x, y, cardWidth, cardHeight, 8 * scale)
      context.fill()
      context.stroke()

      let curY = y + padY
      if (overlay.title) {
        context.fillStyle = overlay.accent
        context.font = `700 ${headSize}px system-ui`
        context.fillText(overlay.title.toUpperCase(), x + padX, curY + headSize * 0.9, cardWidth - padX * 2)
        curY += headH
      }
      context.font = `500 ${rowSize}px system-ui`
      for (const entry of overlay.entries) {
        drawLegendSwatch(context, x + padX, curY + (rowH - iconSize) / 2, iconSize, entry.color, entry.shape)
        context.fillStyle = '#e7eff7'
        context.fillText(entry.label, x + padX + iconSize + 10 * scale, curY + rowSize * 0.95, cardWidth - padX * 2 - iconSize - 10 * scale)
        curY += rowH + rowGap
      }
    } else {
      const fontSize = Math.round(16 * scale)
      const padX = Math.round(14 * scale)
      const padY = Math.round(8 * scale)
      context.font = `500 ${fontSize}px system-ui`
      cardWidth = Math.min(maxCardWidth, Math.round(context.measureText(overlay.text).width + padX * 2))
      cardHeight = Math.round(padY * 2 + fontSize * 1.15)
      const x = isRight ? width - marginX - cardWidth : marginX
      const y = isBottom ? offsets[overlay.position] - cardHeight : offsets[overlay.position]

      context.fillStyle = 'rgba(7, 15, 25, 0.78)'
      context.strokeStyle = 'rgba(170, 200, 225, 0.18)'
      context.lineWidth = 1
      context.beginPath()
      context.roundRect(x, y, cardWidth, cardHeight, 6 * scale)
      context.fill()
      context.stroke()

      context.fillStyle = '#cbd7e4'
      context.fillText(overlay.text, x + padX, y + padY + fontSize * 0.92, cardWidth - padX * 2)
    }

    if (isBottom) offsets[overlay.position] -= cardHeight + stackGap
    else offsets[overlay.position] += cardHeight + stackGap
    context.restore()
  }
}
