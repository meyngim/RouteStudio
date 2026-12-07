import { countryAppearance } from '../effects'
import { Cartesian2, Cartographic, Math as CesiumMath } from 'cesium'
import { formats, type Project } from '../project'
import { loadFlags } from './flags'
import { getGeography, loadMapData, wrapLongitude, type Coordinate, type Polygon } from './geography'
import { adminBoundaryRange } from './labels'
import { createMotion } from './motion'
import type { ImageAssets } from './images'
import { drawOverlay } from './overlay'

function coordinates(position: Parameters<typeof Cartographic.fromCartesian>[0]): Coordinate {
  const { longitude, latitude } = Cartographic.fromCartesian(position)
  return [CesiumMath.toDegrees(longitude), CesiumMath.toDegrees(latitude)]
}

function mapPath(lines: Coordinate[][], closed: boolean) {
  const path = new Path2D()
  let west = Infinity
  let east = -Infinity
  let south = Infinity
  let north = -Infinity
  for (const line of lines) {
    for (const [index, [lon, lat]] of line.entries()) {
      if (index === 0) path.moveTo(lon, -lat)
      else path.lineTo(lon, -lat)
      west = Math.min(west, lon)
      east = Math.max(east, lon)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
    if (closed) path.closePath()
  }
  return { path, west, east, south, north }
}

let world: Promise<ReturnType<typeof prepareWorld>> | undefined
function prepareWorld(countries: Record<string, Polygon[]>) {
  return Object.entries(countries).flatMap(([code, polygons]) =>
    polygons.map(polygon => ({ code, ...mapPath(polygon, true) })))
}

export function createFlat(host: HTMLElement, overlay: HTMLCanvasElement, project: Project) {
  const canvas = document.createElement('canvas')
  host.append(canvas)
  const context = canvas.getContext('2d', { alpha: false })!
  const foreground = overlay.getContext('2d')!
  const motion = createMotion(project)
  const stops = motion.stops.map(city => [city.longitude, city.latitude] as const)
  const route = motion.route.map(coordinates)
  const selected = new Map(motion.stops.map((city, index) => [city.code, index === 0 ? '#ffc681' : '#91f3cb']))
  let stopPoints: Cartesian2[] = []
  let ground: { centerLon: number, centerLat: number, degreesX: number, degreesY: number } | undefined
  let assets: {
    countries: ReturnType<typeof prepareWorld>
    geography: Awaited<ReturnType<typeof getGeography>>
    boundaries: ReturnType<typeof mapPath>[]
    flags: Map<string, HTMLImageElement>
  } | undefined

  world ??= loadMapData<Record<string, Polygon[]>>('flat-world.json').then(prepareWorld).catch(error => {
    world = undefined
    throw error
  })
  const ready = Promise.all([world, getGeography(), loadFlags(motion.stops)]).then(([countries, geography, flags]) => {
    assets = { countries, geography, boundaries: geography.borders.map(({ points }) => mapPath([points], false)), flags }
  })

  function draw(frame: number, settings: Project, images: ImageAssets, focusLeg?: number, draftWaypoints?: Coordinate[]) {
    if (!assets) return
    const { width, height } = formats[settings.format]
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const { position, camera, travel, highlights } = motion.frame(frame, settings, focusLeg, draftWaypoints)
    const [centerLon, centerLat] = coordinates(position)
    const scale = Math.max(width / 360, Math.min(width, height) * 111_195 / (camera.range * 1.18))
    const halfWidth = width / scale / 2
    const halfHeight = height / scale / 2
    ground = { centerLon, centerLat, degreesX: halfWidth * 2, degreesY: halfHeight * 2 }
    const { water, land, border, administrative } = settings.mapStyle
    const appearances = new Map(Object.entries(settings.effects.countries).map(([code, style]) =>
      [code, countryAppearance(settings, frame, style)]))

    context.fillStyle = water
    context.fillRect(0, 0, width, height)
    context.lineJoin = 'round'
    context.lineCap = 'round'

    for (const offset of [-360, 0, 360]) {
      const west = centerLon - halfWidth - offset
      const east = centerLon + halfWidth - offset
      function visible(shape: ReturnType<typeof mapPath>) {
        return shape.west <= east && shape.east >= west && shape.south <= centerLat + halfHeight && shape.north >= centerLat - halfHeight
      }
      context.setTransform(scale, 0, 0, scale, width / 2 + (offset - centerLon) * scale, height / 2 + centerLat * scale)
      const visibleCountries = assets.countries.filter(visible)
      context.fillStyle = land
      for (const { path } of visibleCountries) {
        context.fill(path, 'evenodd')
      }
      if (settings.geography.boundaries && camera.range < adminBoundaryRange) {
        context.strokeStyle = administrative + '76'
        context.lineWidth = 1.5 / scale
        for (const { path } of assets.boundaries.filter(visible)) context.stroke(path)
      }
      for (const { code, path } of visibleCountries) {
        const tint = appearances.has(code) ? undefined : selected.get(code)
        context.strokeStyle = tint ?? (border + '99')
        context.lineWidth = (tint ? 2.5 : 1.25) / scale
        context.stroke(path)
      }
      for (const { code, path } of visibleCountries) {
        const style = settings.effects.countries[code]
        const appearance = appearances.get(code)
        const tint = style?.fill ?? selected.get(code)
        const opacity = appearance?.fill ?? (settings.highlights ? highlights.get(code) ?? 0 : 0)
        if (tint && opacity > 0) {
          context.fillStyle = tint
          context.globalAlpha = opacity
          context.fill(path, 'evenodd')
        }
        if (style && appearance && appearance.border > 0) {
          context.strokeStyle = style.border
          context.lineWidth = style.width / scale
          context.globalAlpha = appearance.border
          context.stroke(path)
        }
      }
      context.globalAlpha = 1
    }
    context.resetTransform()

    function point(longitude: number, latitude: number) {
      return new Cartesian2(width / 2 + wrapLongitude(longitude - centerLon) * scale, height / 2 - (latitude - centerLat) * scale)
    }

    let previous: Cartesian2 | undefined
    const routePoints = route.map(([lon, lat]) => {
      const projected = point(lon, lat)
      // The wrap opposite the camera is outside the shot. Break the path there
      // so a far-side segment never draws a line across the frame.
      const discontinuity = previous && Math.abs(projected.x - previous.x) > 180 * scale
      previous = projected
      return discontinuity ? undefined : projected
    })
    stopPoints = stops.map(([lon, lat]) => point(lon, lat))
    drawOverlay(foreground, settings, frame, motion.stops, stopPoints, routePoints, travel, motion.routeHead(travel), assets.flags, images, point, {
      labels: assets.geography.labels,
      project: label => point(label.longitude, label.latitude),
      distance: camera.range,
    })
  }

  let destroyed = false
  return {
    draw,
    stopPoint: (id: string) => stopPoints[motion.stops.findIndex(stop => stop.id === id)],
    projectGround(longitude: number, latitude: number) {
      if (!ground) return
      return new Cartesian2(canvas.width * (0.5 + wrapLongitude(longitude - ground.centerLon) / ground.degreesX),
        canvas.height * (0.5 - (latitude - ground.centerLat) / ground.degreesY))
    },
    pickGround(x: number, y: number): Coordinate | undefined {
      if (!ground) return
      const latitude = ground.centerLat - (y - 0.5) * ground.degreesY
      if (Math.abs(latitude) > 90) return
      const longitude = wrapLongitude(ground.centerLon + (x - 0.5) * ground.degreesX)
      return [Number(longitude.toFixed(5)), Number(latitude.toFixed(5))]
    },
    cameraPose: motion.cameraPose, canvas,
    isSettled: () => Boolean(assets),
    async warmUp(drawFrame: () => void) {
      await ready
      if (!destroyed) drawFrame()
    },
    destroy() { destroyed = true; canvas.remove() },
  }
}
