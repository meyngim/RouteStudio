import {
  Cartesian3, CesiumWidget, Color, Ellipsoid, EllipsoidalOccluder, SceneTransforms,
  TileMapServiceImageryProvider, buildModuleUrl,
} from 'cesium'
import { flagUrl, type Project } from '../project'
import { loadBorders } from './borders'
import { createMotion } from './motion'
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
  let renderError: Error | undefined
  scene.renderError.addEventListener((_scene, error: Error) => { renderError = error })

  let borders: Awaited<ReturnType<typeof loadBorders>> | undefined
  let flags = new Map<string, HTMLImageElement>()
  let imagery: ReturnType<typeof scene.imageryLayers.addImageryProvider> | undefined
  const ready = Promise.all([
    loadBorders(scene, motion, abort.signal).then(result => { borders = result }),
    Promise.all(motion.stops.map(async city => {
      const url = flagUrl(city)
      if (!url) return
      const flag = new Image()
      flag.src = url
      try {
        await flag.decode()
        flags.set(city.id, flag)
      } catch {
        // The country name remains in the map label when a flag file is unavailable.
      }
    })),
    TileMapServiceImageryProvider.fromUrl(buildModuleUrl('Assets/Textures/NaturalEarthII')).then(provider => {
      if (!widget.isDestroyed()) imagery = scene.imageryLayers.addImageryProvider(provider)
    }),
  ])

  function point(world: Cartesian3) {
    const offset = Cartesian3.subtract(world, camera.positionWC, cameraToPoint)
    if (Cartesian3.dot(offset, camera.directionWC) <= 0 || !occluder.isPointVisible(world)) return
    return SceneTransforms.worldToWindowCoordinates(scene, world)
  }

  function draw(frame: number, settings: Project) {
    if (renderError) throw renderError
    const { position, camera: view, travel, highlights } = motion.frame(frame, settings)
    camera.lookAt(position, view)
    occluder.cameraPosition = camera.positionWC
    borders?.update(highlights, settings.highlights)

    if (imagery) {
      const cinematic = settings.theme === 'cinematic'
      imagery.brightness = cinematic ? 0.58 : 0.91
      imagery.contrast = cinematic ? 1.17 : 1.07
      imagery.saturation = cinematic ? 0.68 : 0.9
    }

    widget.resize()
    widget.render()
    if (renderError) throw renderError
    drawOverlay(context, settings, motion.stops, motion.stopPositions.map(point), motion.route.map(point), travel, flags)
  }

  const isSettled = () => Boolean(borders?.ready && scene.globe.tilesLoaded)

  async function warmUp(drawFrame: () => void) {
    await ready
    abort.signal.throwIfAborted()
    const deadline = performance.now() + 25000
    do {
      drawFrame()
      if (isSettled()) return
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      abort.signal.throwIfAborted()
    } while (performance.now() < deadline)
    throw new Error('The map could not finish loading. Try again.')
  }

  function destroy() {
    abort.abort()
    flags.clear()
    widget.destroy()
  }

  return { draw, warmUp, isSettled, canvas: scene.canvas, destroy }
}

export type Flight = ReturnType<typeof createFlight>
