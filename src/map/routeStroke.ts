import { Cartesian2 } from 'cesium'
import { defaultLine, type LineStyle } from '../layers'
import { routeColors, type City, type Project } from '../project'
import { samplesPerLeg } from './motion'

type Point = Cartesian2 | undefined

export function trace(context: CanvasRenderingContext2D, points: Point[], color: string, width: number, dash: number[] = []) {
  context.strokeStyle = color
  context.lineWidth = width
  context.setLineDash(dash)
  context.beginPath()
  let previous: Point
  for (const point of points) {
    if (point) {
      if (previous) context.lineTo(point.x, point.y)
      else context.moveTo(point.x, point.y)
    }
    previous = point
  }
  context.stroke()
  context.setLineDash([])
}

function dashPattern(style: LineStyle) {
  const { pattern, width } = style
  if (pattern === 'dotted') return [0.1, width * 2.25]
  if (pattern === 'dashed' || style.effect === 'moving') return [width * 3.2, width * 2.4]
  return []
}

function drawArrow(context: CanvasRenderingContext2D, at: Cartesian2, from: Cartesian2, style: LineStyle) {
  const size = Math.max(8, style.width * 1.55)
  context.save()
  context.translate(at.x, at.y)
  context.rotate(Math.atan2(at.y - from.y, at.x - from.x))
  context.fillStyle = style.color
  context.beginPath()
  context.moveTo(0, 0)
  context.lineTo(-size * 2, -size)
  context.lineTo(-size * 1.45, 0)
  context.lineTo(-size * 2, size)
  context.closePath()
  context.fill()
  context.restore()
}

export function drawStyledRoute(context: CanvasRenderingContext2D, project: Project, frame: number, stops: City[],
  route: Point[], head: number) {
  const { global, legs } = project.routeStyles
  const fallback = { ...defaultLine, color: routeColors[project.routeColor].value }
  const segments = stops.slice(1).map((to, index) => {
    const custom = legs.find(leg => leg.from === stops[index].id && leg.to === to.id)?.style ?? global
    const start = index * samplesPerLeg
    return { points: route.slice(start, start + samplesPerLeg + 1), style: custom ?? fallback, custom, local: custom !== global, start }
  })
  context.save()
  for (const { points, custom, style } of segments) {
    context.globalAlpha = style.opacity
    trace(context, points, '#c5d7e984', custom ? Math.min(3, style.width) : 2.5, [4, 10])
  }
  for (const { points, custom, local, style, start } of segments) {
    if (!style.opacity) continue
    const { window } = style
    const windowProgress = window ? Math.min(1, Math.max(0, (frame - window.start) / (window.end - window.start))) : undefined
    const drawn = local ? (windowProgress ?? 0) * samplesPerLeg : (windowProgress ?? 0) * (route.length - 1) - start
    const progress = Math.max(0, Math.min(samplesPerLeg,
      style.effect === 'draw' && windowProgress !== undefined ? drawn : head - start))
    if (progress <= 0) continue
    const index = Math.min(samplesPerLeg - 1, Math.floor(progress))
    const current = points[index]
    const next = points[index + 1]
    const tip = current && next ? Cartesian2.lerp(current, next, progress - index, new Cartesian2()) : undefined
    const traveled = [...points.slice(0, index + 1), tip]
    const dash = dashPattern(style)
    context.globalAlpha = style.opacity
    const effectFrame = window ? Math.min(window.end, Math.max(window.start, frame)) - window.start : frame
    context.lineDashOffset = style.effect === 'moving' ? -effectFrame * 0.9 : 0
    trace(context, traveled, '#021119aa', custom ? style.width + 2.6 : 10, dash)
    if (style.effect === 'glow' && (!window || (frame >= window.start && frame < window.end))) {
      context.shadowColor = style.color
      context.shadowBlur = style.width * (1.6 + 1.3 * Math.sin(effectFrame * Math.PI / 22) ** 2)
    }
    trace(context, traveled, style.color, style.width, dash)
    context.shadowBlur = 0
    if (style.arrow && tip && current && next) {
      const from = progress === index ? points[index - 1] : current
      if (from) drawArrow(context, tip, from, style)
    }
  }
  context.restore()
}
