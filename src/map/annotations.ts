import { annotationOpacity, annotationRange } from '../annotations'
import type { Project } from '../project'
import type { MapProjection } from './geography'
import { overlaps, type LabelBox } from './labels'

const wordSegments = new Intl.Segmenter(undefined, { granularity: 'word' })

function wrapText(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const { segment } of wordSegments.segment(text)) {
    if (line && segment.trim() && context.measureText(line + segment).width > width) {
      lines.push(line.trimEnd())
      line = segment
    } else line += segment
  }
  if (line.trim()) lines.push(line.trimEnd())
  return lines
}

function placeBox(x: number, y: number, width: number, height: number,
  canvas: HTMLCanvasElement, reserved: LabelBox[]): LabelBox {
  const gap = 26
  const side = x + width + gap < canvas.width - 12 ? 1 : -1
  const candidates = [
    [x + (side === 1 ? gap : -width - gap), y - height - gap],
    [x + (side === 1 ? -width - gap : gap), y - height - gap],
    [x + (side === 1 ? gap : -width - gap), y + gap],
    [x + (side === 1 ? -width - gap : gap), y + gap],
    [x - width / 2, y - height - gap],
    [x - width / 2, y + gap],
  ].map(([left, top]) => {
    left = Math.max(12, Math.min(left, canvas.width - width - 12))
    top = Math.max(12, Math.min(top, canvas.height - height - 12))
    return { left, top, right: left + width, bottom: top + height }
  })
  return candidates.find(box => !reserved.some(other => overlaps(box, other))) ?? candidates[0]
}

export function layoutAnnotations(context: CanvasRenderingContext2D, project: Project, frame: number,
  projectPoint: MapProjection, reserved: LabelBox[]) {
  if (!project.annotations.length) return []
  const { width, height } = context.canvas
  const maxWidth = Math.min(width * 0.60, 700)
  context.save()
  const items = project.annotations.flatMap(annotation => {
    const range = annotationRange(project, annotation)
    if (!range || frame < range.start || frame >= range.end) return []
    const opacity = annotationOpacity(frame, range.start, range.end, annotation.fade)
    if (opacity <= 0) return []
    const point = projectPoint(...annotation.anchor)
    if (!point || point.x < 0 || point.x > width || point.y < 0 || point.y > height) return []
    const font = '700 ' + annotation.size + 'px system-ui'
    context.font = font
    const lines = wrapText(context, annotation.text, maxWidth)
    const textWidth = Math.min(maxWidth, Math.max(...lines.map(line => context.measureText(line).width)))
    const lineHeight = Math.ceil(annotation.size * 1.22)
    const box = placeBox(point.x, point.y, Math.ceil(textWidth) + 32, lines.length * lineHeight + 20, context.canvas, reserved)
    reserved.push(box)
    reserved.push({ left: point.x - 8, right: point.x + 8, top: point.y - 8, bottom: point.y + 8 })
    return [{ point, color: annotation.color, opacity, font, lines, textWidth, lineHeight, box }]
  })
  context.restore()
  return items
}

export function drawAnnotations(context: CanvasRenderingContext2D, items: ReturnType<typeof layoutAnnotations>) {
  context.save()
  context.textAlign = 'left'
  context.textBaseline = 'middle'
  for (const { point, color, opacity, font, lines, textWidth, lineHeight, box } of items) {
    const { left, top, right, bottom } = box
    const endX = Math.max(left + 6, Math.min(point.x, right - 6))
    const endY = point.y > bottom ? bottom : point.y < top ? top : Math.max(top + 6, Math.min(point.y, bottom - 6))
    context.globalAlpha = opacity
    context.beginPath()
    context.moveTo(point.x, point.y)
    context.lineTo(endX, endY)
    context.lineWidth = 3
    context.strokeStyle = '#091725'
    context.stroke()
    context.lineWidth = 1.5
    context.strokeStyle = color
    context.stroke()
    context.beginPath()
    context.arc(point.x, point.y, 6, 0, Math.PI * 2)
    context.lineWidth = 3
    context.strokeStyle = '#091725'
    context.stroke()
    context.fillStyle = color
    context.fill()
    context.beginPath()
    context.roundRect(left, top, right - left, bottom - top, 9)
    context.fillStyle = '#091725f2'
    context.fill()
    context.lineWidth = 2
    context.strokeStyle = color
    context.stroke()
    context.font = font
    context.fillStyle = '#f3f8fb'
    lines.forEach((line, index) => context.fillText(line, left + 16, top + 10 + (index + 0.5) * lineHeight, Math.ceil(textWidth)))
  }
  context.restore()
}
