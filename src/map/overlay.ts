import { Cartesian2 } from 'cesium'
import { formats, routeColors, type City, type Project } from '../project'

function marker(context: CanvasRenderingContext2D, point: Cartesian2, city: City, name: string, flag: HTMLImageElement | undefined, accent: string, above: boolean) {
  const { x, y } = point
  context.fillStyle = '#0a1927'
  context.strokeStyle = accent
  context.lineWidth = 2.5
  context.beginPath()
  context.arc(x, y, 7, 0, 2 * Math.PI)
  context.fill()
  context.stroke()

  const textOffset = flag ? 60 : 16
  context.font = '700 15px system-ui'
  const countryWidth = context.measureText(city.country.toUpperCase()).width
  context.font = '650 32px system-ui'
  const boxWidth = Math.min(context.canvas.width - 24, Math.max(countryWidth, context.measureText(name).width) + textOffset + 15)
  const left = Math.min(context.canvas.width - boxWidth - 12, Math.max(12, above ? x - boxWidth + 10 : x - 10))
  const top = Math.min(context.canvas.height - 82, Math.max(12, above ? y - 90 : y + 20))
  context.fillStyle = '#091725ef'
  context.strokeStyle = '#a0bbd354'
  context.lineWidth = 1.5
  context.beginPath()
  context.roundRect(left, top, boxWidth, 70, 10)
  context.fill()
  context.stroke()

  if (flag) {
    const imageHeight = Math.min(38, 38 * flag.naturalHeight / flag.naturalWidth)
    context.drawImage(flag, left + 14, top + (70 - imageHeight) / 2, 38, imageHeight)
  }
  context.fillStyle = accent
  context.font = '700 15px system-ui'
  context.fillText(city.country.toUpperCase(), left + textOffset, top + 23, boxWidth - textOffset - 15)
  context.fillStyle = '#f3f8fb'
  context.font = '650 32px system-ui'
  context.fillText(name, left + textOffset, top + 54, boxWidth - textOffset - 15)
}

function trace(context: CanvasRenderingContext2D, points: (Cartesian2 | undefined)[], color: string, width: number, dash: number[] = []) {
  context.strokeStyle = color
  context.lineWidth = width
  context.setLineDash(dash)
  context.beginPath()
  let start = true
  for (const point of points) {
    if (!point) {
      start = true
      continue
    }
    if (start) context.moveTo(point.x, point.y)
    else context.lineTo(point.x, point.y)
    start = false
  }
  context.stroke()
  context.setLineDash([])
}

const planeOutline = [
  [0, -20], [4, -9], [5, -2], [20, 9], [20, 13], [5, 7], [4, 15],
  [9, 20], [0, 18], [-9, 20], [-4, 15], [-5, 7], [-20, 13], [-20, 9], [-5, -2], [-4, -9],
]

function drawVehicle(context: CanvasRenderingContext2D, point: Cartesian2, heading: number, flight: boolean) {
  context.save()
  context.translate(point.x, point.y)
  context.rotate(heading + Math.PI / 2)
  context.fillStyle = '#ecfff6'
  context.strokeStyle = '#132f36'
  context.lineWidth = 3
  context.beginPath()
  if (flight) {
    context.moveTo(...planeOutline[0] as [number, number])
    for (const [x, y] of planeOutline.slice(1)) context.lineTo(x, y)
    context.closePath()
  } else {
    context.arc(0, 0, 8, 0, Math.PI * 2)
  }
  context.stroke()
  context.fill()
  context.restore()
}

export function drawOverlay(context: CanvasRenderingContext2D, project: Project, stops: City[], stopPoints: (Cartesian2 | undefined)[],
  route: (Cartesian2 | undefined)[], travel: number, flags: Map<string, HTMLImageElement>) {
  const { width, height } = formats[project.format]
  context.clearRect(0, 0, width, height)
  if (project.theme === 'cinematic') {
    const vignette = context.createRadialGradient(width / 2, height * 0.47, height * 0.22, width / 2, height * 0.47, Math.hypot(width, height) * 0.54)
    vignette.addColorStop(0, 'transparent')
    vignette.addColorStop(1, '#020711aa')
    context.fillStyle = vignette
    context.fillRect(0, 0, width, height)
  }
  context.lineCap = 'round'
  context.lineJoin = 'round'

  if (route.length) {
    const head = travel * (route.length - 1)
    const index = Math.min(route.length - 2, Math.floor(head))
    const current = route[index]
    const next = route[index + 1]
    const tip = current && next ? Cartesian2.lerp(current, next, head - index, new Cartesian2()) : undefined
    trace(context, route, '#c5d7e984', 2.5, [4, 10])
    const traveled = [...route.slice(0, index + 1), tip]
    trace(context, traveled, '#021119aa', 10)
    trace(context, traveled, routeColors[project.routeColor].value, 4.7)
    if (tip && current && next && travel > 0 && travel < 0.995) {
      const heading = Math.atan2(next.y - current.y, next.x - current.x)
      drawVehicle(context, tip, heading, project.preset === 'flight')
    }
  }

  for (const [index, city] of stops.entries()) {
    const point = stopPoints[index]
    if (!point || point.x < 8 || point.x > width - 8 || point.y < 8 || point.y > height - 8) continue
    const last = index === stops.length - 1
    const label = Object.hasOwn(project.labels, city.id) ? project.labels[city.id].trim() : ''
    marker(context, point, city, label || city.name, project.flags ? flags.get(city.id) : undefined, last && index > 0 ? '#91f3cb' : '#ffc681', index > 0)
  }
}
