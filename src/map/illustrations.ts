import { easeProgress } from '../cameraTrack'
import { illustrationRange, type Illustration } from '../illustrations'
import type { Project } from '../project'
import { wrapLongitude, type Coordinate, type MapProjection } from './geography'
import type { ImageAssets } from './images'

const shapes: Record<Illustration['art'], Coordinate[]> = {
  plane: [[50, 0], [36, 6], [10, 8], [-15, 37], [-27, 37], [-17, 7], [-36, 7], [-46, 17], [-50, 17],
    [-46, 0], [-50, -17], [-46, -17], [-36, -7], [-17, -7], [-27, -37], [-15, -37], [10, -8], [36, -6]],
  car: [[50, 13], [43, 23], [-42, 23], [-50, 14], [-50, -14], [-42, -23], [43, -23], [50, -13]],
  ship: [[50, 0], [29, 23], [-40, 23], [-50, 15], [-50, -15], [-40, -23], [29, -23]],
  arrow: [[50, 0], [5, 33], [5, 15], [-50, 15], [-50, -15], [5, -15], [5, -33]],
}

const paths = new WeakMap<Coordinate[], { edges: { from: Coordinate, dx: number, dy: number, start: number, end: number }[], total: number }>()
const radians = Math.PI / 180

function locate(path: Coordinate[], progress: number): Coordinate {
  let measured = paths.get(path)
  if (!measured) {
    let total = 0
    const edges = path.slice(1).map(([lon, lat], index) => {
      const from = path[index]
      const dx = wrapLongitude(lon - from[0])
      const dy = lat - from[1]
      const length = Math.hypot(dx * Math.cos((lat + from[1]) * radians / 2), dy)
      const start = total
      total += length
      return { from, dx, dy, start, end: total }
    })
    measured = { edges, total }
    paths.set(path, measured)
  }
  const at = measured.total * Math.max(0, Math.min(1, progress))
  const edge = measured.edges.find(edge => edge.end >= at) ?? measured.edges.at(-1)!
  const t = edge.end === edge.start ? 0 : (at - edge.start) / (edge.end - edge.start)
  return [wrapLongitude(edge.from[0] + edge.dx * t), edge.from[1] + edge.dy * t]
}

function drawSymbol(context: CanvasRenderingContext2D, art: Illustration['art'], width: number) {
  const scale = width / 100
  context.beginPath()
  for (const [index, [x, y]] of shapes[art].entries()) {
    context[index ? 'lineTo' : 'moveTo'](x * scale, y * scale)
  }
  context.closePath()
  context.lineJoin = 'round'
  context.lineWidth = Math.max(2, width * 0.035)
  context.fillStyle = '#ffd184'
  context.strokeStyle = '#162233'
  context.fill()
  context.stroke()
  if (art === 'car' || art === 'ship') {
    context.fillStyle = '#285468'
    context.fillRect(-17 * scale, -13 * scale, 34 * scale, 26 * scale)
  }
}

export function drawIllustrations(context: CanvasRenderingContext2D, project: Project, frame: number,
  assets: ImageAssets, projectPoint: MapProjection) {
  const { width, height } = context.canvas
  for (const layer of project.illustrations) {
    const range = illustrationRange(project, layer)
    if (!range || frame < range.start || frame >= range.end) continue
    const progress = easeProgress((frame - range.start) / (layer.length - 1), layer.easing)
    const point = projectPoint(...locate(layer.path, progress))
    if (!point) continue
    const size = Math.min(width, height) * (layer.size + (layer.endSize - layer.size) * progress) / 100
    const margin = size * 3
    if (point.x < -margin || point.x > width + margin || point.y < -margin || point.y > height + margin) continue
    let angle = layer.rotation * radians
    if (layer.heading === 'path') {
      const before = projectPoint(...locate(layer.path, progress - 0.002))
      const after = projectPoint(...locate(layer.path, progress + 0.002))
      if (before && after && Math.abs(after.x - before.x) < width / 2) {
        angle += Math.atan2(after.y - before.y, after.x - before.x)
      }
    }
    context.save()
    context.translate(point.x, point.y)
    context.rotate(angle)
    if (layer.image) {
      const image = assets.get(layer.image)
      if (image) {
        const ratio = image.naturalWidth / image.naturalHeight
        const w = size * Math.min(1, ratio)
        const h = size * Math.min(1, 1 / ratio)
        context.drawImage(image, -w / 2, -h / 2, w, h)
      }
    } else drawSymbol(context, layer.art, size)
    context.restore()
  }
}
