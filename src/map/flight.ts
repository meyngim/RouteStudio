import {
  Cartesian2, Cartesian3, Cartographic, CesiumWidget, Color, Ellipsoid, EllipsoidalOccluder, Math as CesiumMath, SceneTransforms,
  TileMapServiceImageryProvider, buildModuleUrl,
} from 'cesium'
import type { Project } from '../project'
import { addAdministrativeBorders, loadBorders } from './borders'
import { loadFlags } from './flags'
import { getGeography, wrapLongitude, type Coordinate } from './geography'
import { adminBoundaryRange } from './labels'
import { createMotion, samplesPerLeg } from './motion'
import type { ImageAssets } from './images'
import { loadRaisedLand } from './raisedLand'
import { drawOverlay } from './overlay'

export function createFlight(host: HTMLElement, overlay: HTMLCanvasElement, project: Project) {
  const abort = new AbortController()
  const widget = new CesiumWidget(host, {
    baseLayer: false,
    useDefaultRenderLoop: false,
    contextOptions: { webgl: { preserveDrawingBuffer: true, alpha: false } },
    skyBox: false,
    orderIndependentTranslucency: false,
    creditContainer: document.createElement('div'),
  })
  const { scene, camera } = widget
  scene.screenSpaceCameraController.enableInputs = false
  scene.backgroundColor = Color.fromCssColorString('#060b16')
  scene.globe.baseColor = Color.fromCssColorString('#11273c')
  scene.globe.enableLighting = false
  scene.fog.enabled = false
  scene.sun = undefined
  scene.moon = undefined
  const context = overlay.getContext('2d')!
  const occluder = new EllipsoidalOccluder(Ellipsoid.WGS84)
  const cameraToPoint = new Cartesian3()
  const motion = createMotion(project)
  let stopPoints: (Cartesian2 | undefined)[] = []
  let renderError: Error | undefined
  scene.renderError.addEventListener((_scene, error: Error) => { renderError = error })

  let raisedLand: Awaited<ReturnType<typeof loadRaisedLand>> | undefined
  let borders: Awaited<ReturnType<typeof loadBorders>> | undefined
  let flags = new Map<string, HTMLImageElement>()
  let geography: Awaited<ReturnType<typeof getGeography>> | undefined
  let administrative: ReturnType<typeof addAdministrativeBorders> | undefined
  let imagery: ReturnType<typeof scene.imageryLayers.addImageryProvider> | undefined
  const ready = Promise.all([
    loadRaisedLand(scene, project.land, abort.signal).then(result => { raisedLand = result }),
    loadBorders(scene, motion, project.effects.countries, abort.signal).then(result => { borders = result }),
    loadFlags(motion.stops).then(result => { flags = result }),
    getGeography().then(result => { geography = result }),
    TileMapServiceImageryProvider.fromUrl(buildModuleUrl('Assets/Textures/NaturalEarthII')).then(provider => {
      if (!widget.isDestroyed()) imagery = scene.imageryLayers.addImageryProvider(provider)
    }),
  ])

  function point(world: Cartesian3) {
    const offset = Cartesian3.subtract(world, camera.positionWC, cameraToPoint)
    if (Cartesian3.dot(offset, camera.directionWC) <= 0 || !occluder.isPointVisible(world)) return
    return SceneTransforms.worldToWindowCoordinates(scene, world)
  }

  function draw(frame: number, settings: Project, images: ImageAssets, focusLeg?: number, draftWaypoints?: Coordinate[]) {
    if (renderError) throw renderError
    const { position, target, camera: view, travel, highlights } = motion.frame(frame, settings, focusLeg, draftWaypoints)
    const showAdmin = settings.geography.boundaries && view.range < adminBoundaryRange
    const elevationAt = raisedLand?.update(settings, frame, showAdmin)
    const stopElevations = motion.stops.map(city => elevationAt?.(city.code, city.longitude, city.latitude) ?? 0)
    function elevationNearStop(step: number) {
      const nearest = Math.round(step)
      return (stopElevations[nearest] ?? 0) * Math.max(0, 1 - Math.abs(step - nearest) * 8)
    }
    function elevated(world: Cartesian3, height: number) {
      if (height === 0) return world
      const location = Cartographic.fromCartesian(world)
      return Cartesian3.fromRadians(location.longitude, location.latitude, location.height + height)
    }
    const liftedCamera = elevated(position, elevationNearStop(target * (motion.stops.length - 1)))
    camera.lookAt(liftedCamera, view)
    occluder.cameraPosition = camera.positionWC
    borders?.update(settings, frame, highlights)
    if (showAdmin && !administrative && geography) administrative = addAdministrativeBorders(scene, geography.borders)
    if (administrative) administrative.show = showAdmin

    if (imagery) {
      const { brightness, contrast, saturation, hue } = settings.mapStyle
      imagery.brightness = brightness
      imagery.contrast = contrast
      imagery.saturation = saturation
      imagery.hue = hue
    }

    widget.resize()
    widget.render()
    if (renderError) throw renderError
    const center = Cartographic.fromCartesian(position)
    const latitude = CesiumMath.toDegrees(center.latitude)
    const longitude = CesiumMath.toDegrees(center.longitude)
    const latitudeSpan = Math.min(100, 20 + view.range / 73_000)
    const longitudeSpan = Math.min(180, latitudeSpan / Math.max(0.1, Math.cos(center.latitude)))
    stopPoints = motion.stopPositions.map((stop, index) => point(elevated(stop, stopElevations[index])))
    const routePoints = motion.route.map((world, index) => point(elevated(world, elevationNearStop(index / samplesPerLeg))))
    drawOverlay(context, settings, frame, motion.stops, stopPoints, routePoints, travel, motion.routeHead(travel), flags, images,
      (longitude, latitude) => point(Cartesian3.fromDegrees(longitude, latitude, elevationAt?.('', longitude, latitude) ?? 0)), geography && {
      labels: geography.labels,
      distance: view.range,
      project: label => Math.abs(label.latitude - latitude) <= latitudeSpan
        && Math.abs(wrapLongitude(label.longitude - longitude)) <= longitudeSpan
        ? point(Cartesian3.fromDegrees(label.longitude, label.latitude,
          elevationAt?.(label.code ?? label.id.slice(8), label.longitude, label.latitude) ?? 0)) : undefined,
    })
  }

  const isSettled = () => Boolean(raisedLand?.ready && borders?.ready && scene.globe.tilesLoaded && (!administrative?.show || administrative.ready))

  async function warmUp(drawFrame: () => void) {
    await ready
    abort.signal.throwIfAborted()
    const deadline = performance.now() + 25000
    do {
      const geometryWasReady = borders?.ready && raisedLand?.ready
      drawFrame()
      if (isSettled()) {
        if (!geometryWasReady) drawFrame()
        return
      }
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      abort.signal.throwIfAborted()
    } while (performance.now() < deadline)
    throw new Error('The map could not finish loading. Try again.')
  }

  function projectGround(longitude: number, latitude: number) {
    return point(Cartesian3.fromDegrees(longitude, latitude))
  }

  function pickGround(x: number, y: number): Coordinate | undefined {
    const canvas = scene.canvas
    const hit = camera.pickEllipsoid(new Cartesian2(x * canvas.clientWidth, y * canvas.clientHeight), Ellipsoid.WGS84)
    if (!hit) return
    const { longitude, latitude } = Cartographic.fromCartesian(hit)
    const degrees = (radians: number) => Math.round(CesiumMath.toDegrees(radians) * 1e5) / 1e5
    return [degrees(longitude), degrees(latitude)]
  }

  function destroy() {
    abort.abort()
    flags.clear()
    widget.destroy()
  }

  return { draw, stopPoint: (id: string) => stopPoints[motion.stops.findIndex(stop => stop.id === id)], cameraPose: motion.cameraPose, warmUp, isSettled, pickGround, projectGround, canvas: scene.canvas, destroy }
}

export type Flight = ReturnType<typeof createFlight>
