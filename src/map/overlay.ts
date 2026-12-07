import { drawIllustrations } from './illustrations'
import { drawAnnotations, layoutAnnotations } from './annotations'
import { drawAttackArrows, drawNewsOverlays, drawStrikeMarkers } from './newsOverlay'
import { drawControlZones, drawRangeRings, drawUnitSymbols } from './newsPack2Overlay'
import type { MapProjection } from './geography'
import { Cartesian2 } from 'cesium'
import { pinProgress, type PinStyle } from '../effects'
import { formats, routeColors, type City, type Project } from '../project'

import { drawStyledRoute, trace } from './routeStroke'
import { drawImageLayers, type ImageAssets } from './images'
import { drawGeographicLabels, overlaps, type GeographicFrame, type LabelBox } from './labels'

function calloutBox(context: CanvasRenderingContext2D, point: Cartesian2, city: City, name: string, flag: HTMLImageElement | undefined,
  above: boolean, toLeft: boolean, padding: number) {
  const { x, y } = point
  const textOffset = flag ? 60 : 16
  context.font = '700 15px system-ui'
  const countryWidth = context.measureText(city.country.toUpperCase()).width
  context.font = '650 32px system-ui'
  const boxWidth = Math.min(context.canvas.width - 24, Math.max(countryWidth, context.measureText(name).width) + textOffset + 15)
  const left = Math.min(context.canvas.width - boxWidth - 12, Math.max(12, toLeft ? x - boxWidth + 10 : x - 10))
  const top = Math.min(context.canvas.height - 82, Math.max(12, above ? y - 90 - padding : y + 20 + padding))
  return { left, top, right: left + boxWidth, bottom: top + 70 }
}

type PinArtwork = { image: HTMLImageElement, width: number, height: number }

function pinDropOffset(size: number, progress: number) {
  return size * 2.8 * (1 - progress) ** 3
}

function drawPin(context: CanvasRenderingContext2D, { x, y }: Cartesian2, accent: string,
  style: PinStyle | undefined, progress: number | null, artwork: PinArtwork | undefined) {
  if (progress === null) return
  const size = style?.size ?? 14
  const radius = size / 2
  const color = style?.color ?? accent
  context.save()
  context.strokeStyle = color
  context.lineWidth = 2.5
  if (style?.effect === 'pulse' && progress < 1) {
    for (const phase of [progress * 2, progress * 2 - 1]) {
      if (phase < 0 || phase >= 1) continue
      context.globalAlpha = 0.9 * (1 - phase)
      context.beginPath()
      context.arc(x, y, radius + 4 + size * phase, 0, 2 * Math.PI)
      context.stroke()
    }
    context.globalAlpha = 1
  }
  const offset = style?.effect === 'drop' ? pinDropOffset(size, progress) : 0
  if (artwork) {
    const { image, width, height } = artwork
    context.drawImage(image, x - width / 2, y - offset - height, width, height)
  } else if (style?.effect === 'drop') {
    const top = y - offset - radius * 1.5
    context.fillStyle = color
    context.strokeStyle = '#0a1927'
    context.beginPath()
    context.moveTo(x, y - offset)
    context.bezierCurveTo(x - radius, y - offset - radius, x - radius, top - radius, x, top - radius)
    context.bezierCurveTo(x + radius, top - radius, x + radius, y - offset - radius, x, y - offset)
    context.fill()
    context.stroke()
    context.fillStyle = '#0a1927'
    context.beginPath()
    context.arc(x, top - radius * 0.15, radius * 0.35, 0, 2 * Math.PI)
    context.fill()
  } else {
    context.fillStyle = '#0a1927'
    context.beginPath()
    context.arc(x, y, radius, 0, 2 * Math.PI)
    context.fill()
    context.stroke()
  }
  context.restore()
}

function drawCallout(context: CanvasRenderingContext2D, city: City, name: string,
  flag: HTMLImageElement | undefined, accent: string, box: LabelBox) {
  const { left, top, right } = box
  const boxWidth = right - left
  const textOffset = flag ? 60 : 16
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

export function drawOverlay(context: CanvasRenderingContext2D, project: Project, frame: number, stops: City[], stopPoints: (Cartesian2 | undefined)[],
  route: (Cartesian2 | undefined)[], travel: number, head: number, flags: Map<string, HTMLImageElement>, images: ImageAssets, projectPoint: MapProjection, geography?: GeographicFrame) {
  const { width, height } = formats[project.format]
  context.clearRect(0, 0, width, height)
  if (project.mapStyle.vignette) {
    const vignette = context.createRadialGradient(width / 2, height * 0.47, height * 0.22, width / 2, height * 0.47, Math.hypot(width, height) * 0.54)
    vignette.addColorStop(0, 'transparent')
    vignette.addColorStop(1, '#020711aa')
    context.fillStyle = vignette
    context.fillRect(0, 0, width, height)
  }
  context.lineCap = 'round'
  context.lineJoin = 'round'

  const reserved: LabelBox[] = []
  if (project.zones.length) drawControlZones(context, project, frame, projectPoint)
  if (project.rangeRings.length) drawRangeRings(context, project, frame, projectPoint)
  if (route.length) {
    const index = Math.min(route.length - 2, Math.floor(head))
    const current = route[index]
    const next = route[index + 1]
    const tip = current && next ? Cartesian2.lerp(current, next, head - index, new Cartesian2()) : undefined
    if (project.routeStyles.global || project.routeStyles.legs.some(leg =>
      stops.some((stop, at) => leg.from === stop.id && leg.to === stops[at + 1]?.id))) drawStyledRoute(context, project, frame, stops, route, head)
    else {
      trace(context, route, '#c5d7e984', 2.5, [4, 10])
      const traveled = [...route.slice(0, index + 1), tip]
      trace(context, traveled, '#021119aa', 10)
      trace(context, traveled, routeColors[project.routeColor].value, 4.7)
    }
    if (tip && current && next && travel > 0 && travel < 0.995) {
      const heading = Math.atan2(next.y - current.y, next.x - current.x)
      drawVehicle(context, tip, heading, project.preset === 'flight')
      reserved.push({ left: tip.x - 24, right: tip.x + 24, top: tip.y - 24, bottom: tip.y + 24 })
    }
  }

  const callouts = stops.flatMap((city, index) => {
    const point = stopPoints[index]
    if (!point || point.x < 8 || point.x > width - 8 || point.y < 8 || point.y > height - 8) return []
    const label = Object.hasOwn(project.labels, city.id) ? project.labels[city.id].trim() : ''
    const name = label || city.name
    const flag = project.flags ? flags.get(city.id) : undefined
    const pin = Object.hasOwn(project.effects.pins, city.id) ? project.effects.pins[city.id] : undefined
    const progress = pin ? pinProgress(project, frame, pin) : 1
    const size = pin?.size ?? 14
    const image = pin?.image ? images.get(pin.image) : undefined
    const scale = image ? size / Math.max(image.naturalWidth, image.naturalHeight) : 0
    const artwork = image ? { image, width: image.naturalWidth * scale, height: image.naturalHeight * scale } : undefined
    const rise = pin?.effect === 'drop' && progress !== null ? pinDropOffset(size, progress) : 0
    const padding = pin?.effect === 'drop' ? size * 1.25 : Math.max(0, size / 2 - 13)
    let box: LabelBox | undefined
    if (pin?.callout !== false) {
      const above = index > 0
      const placement = (top: boolean, left: boolean) => calloutBox(context, point, city, name, flag, top, left,
        artwork && top ? artwork.height + rise : padding)
      const preferred = placement(above, above)
      box = preferred
      if (reserved.some(other => overlaps(preferred, other))) {
        const alternatives = [placement(!above, !above), placement(!above, above), placement(above, !above)]
        box = alternatives.find(candidate => !reserved.some(other => overlaps(candidate, other))) ?? preferred
      }
    }
    if (box) reserved.push(box)
    if (progress !== null) {
      const radius = size / 2 + 2
      const pulse = pin?.effect === 'pulse' && progress < 1 ? radius + size + 4 : 0
      const halfWidth = Math.max(artwork ? artwork.width / 2 + 2 : radius, pulse)
      const top = artwork ? Math.max(artwork.height + rise, pulse)
        : pin?.effect === 'drop' ? rise + size * 1.25 : Math.max(radius, pulse)
      reserved.push({ left: point.x - halfWidth, right: point.x + halfWidth,
        top: point.y - top, bottom: point.y + Math.max(artwork ? 2 : radius, pulse) })
    }
    const accent = index > 0 && index === stops.length - 1 ? '#91f3cb' : '#ffc681'
    return [{ point, city, name, flag, accent, box, pin, progress, artwork }]
  })
  const annotations = layoutAnnotations(context, project, frame, projectPoint, reserved)
  if (geography && (project.geography.cities || project.geography.regions || project.geography.countries
    || Object.keys(project.geography.labels).length)) {
    drawGeographicLabels(context, geography, project.geography, reserved, new Set(callouts.flatMap(({ box, city }) => box ? [city.id] : [])))
  }
  if (project.illustrations.length) drawIllustrations(context, project, frame, images, projectPoint)
  if (project.arrows.length) drawAttackArrows(context, project, frame, projectPoint)
  if (project.strikes.length) drawStrikeMarkers(context, project, frame, projectPoint)
  if (project.units.length) drawUnitSymbols(context, project, frame, projectPoint)
  for (const { point, accent, pin, progress, artwork } of callouts) drawPin(context, point, accent, pin, progress, artwork)
  for (const { city, name, flag, accent, box } of callouts) {
    if (box) drawCallout(context, city, name, flag, accent, box)
  }
  if (annotations.length) drawAnnotations(context, annotations)
  if (project.images.length) drawImageLayers(context, project, frame,
    new Map(stops.map((city, index) => [city.id, stopPoints[index]])), images)
  if (project.overlays.length) drawNewsOverlays(context, project, frame)
}
