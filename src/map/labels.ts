import type { Cartesian2 } from 'cesium'
import type { GeographySettings } from '../project'
import type { GeographicLabel } from './geography'

export type LabelBox = { left: number, right: number, top: number, bottom: number }
export function overlaps(box: LabelBox, other: LabelBox) {
  return box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top
}

export type GeographicFrame = {
  labels: GeographicLabel[]
  project: (label: GeographicLabel) => Cartesian2 | undefined
  distance: number
}

const styles = {
  countries: { size: 33, weight: 720, color: '#ebf6fa' },
  regions: { size: 21, weight: 680, color: '#b6d9df' },
  cities: { size: 25, weight: 620, color: '#f4f8fb' },
}

function visibility(label: GeographicLabel, distance: number) {
  const maxRange = label.kind === 'countries' ? 25_000_000
    : label.kind === 'regions' ? 1_650_000 : Math.max(680_000, 7_000_000 / (1 + (label.priority - 3) * 2.8))
  return Math.min(1, (1 - distance / maxRange) * 5)
}

export const adminBoundaryRange = 2_200_000

export function drawGeographicLabels(context: CanvasRenderingContext2D, frame: GeographicFrame, settings: GeographySettings,
  reserved: LabelBox[], routeCities: Set<string>) {
  const { width, height } = context.canvas
  const pinned: GeographicLabel[] = []
  const automatic: GeographicLabel[] = []
  for (const label of frame.labels) {
    const mode = settings.labels[label.id]
    if (mode === 'hide' || (label.cityId && routeCities.has(label.cityId))) continue
    if (mode === 'pin') pinned.push(label)
    else if (settings[label.kind]) automatic.push(label)
  }

  context.save()
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.strokeStyle = '#101e2bf2'
  context.lineJoin = 'round'
  context.lineWidth = 5

  const labelBudget = frame.distance >= adminBoundaryRange ? 18 : 36
  let rendered = 0
  for (const label of [...pinned, ...automatic]) {
    const isPinned = settings.labels[label.id] === 'pin'
    if (!isPinned && rendered >= labelBudget) break
    const opacity = isPinned ? 1 : visibility(label, frame.distance)
    if (opacity <= 0) continue
    const point = frame.project(label)
    if (!point || point.x < 0 || point.x > width || point.y < 0 || point.y > height) continue
    const { size, weight, color } = styles[label.kind]
    const name = label.kind === 'cities' ? label.name : label.name.toUpperCase()
    context.font = weight + ' ' + size + 'px system-ui'
    const halfWidth = context.measureText(name).width / 2 + 8
    const halfHeight = size / 2 + 5
    const yOffsets = label.kind === 'cities' ? [size, -size] : [0, -size, size]
    for (const offset of yOffsets) {
      const y = point.y + offset
      const box = { left: point.x - halfWidth, right: point.x + halfWidth, top: y - halfHeight, bottom: y + halfHeight }
      if (box.left < 8 || box.right > width - 8 || box.top < 8 || box.bottom > height - 8
        || reserved.some(other => overlaps(box, other))) continue
      context.globalAlpha = opacity
      context.fillStyle = color
      context.strokeText(name, point.x, y)
      context.fillText(name, point.x, y)
      if (label.kind === 'cities') {
        context.beginPath()
        context.arc(point.x, point.y, 3, 0, 2 * Math.PI)
        context.fill()
      }
      reserved.push(box)
      rendered += 1
      break
    }
  }
  context.restore()
}
