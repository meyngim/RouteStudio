// Dev-only render harness used by scripts/snapshots.mjs.
// Renders selected frames of a project with the same renderer and evaluator as preview and export.
import 'cesium/Build/Cesium/Widgets/widgets.css'
import { artworkSources } from './artwork'
import { decodeOverlay } from './map/images'
import { formats, parseProject } from './project'
import { frameCount } from './timeline'

type SnapshotResult = { frames: Record<number, string>, error?: string, width: number, height: number }

declare global {
  interface Window {
    __snapshot?: SnapshotResult
    __compare?: (a: string, b: string) => Promise<number>
  }
}

async function loadImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

// Returns the fraction of pixels whose max channel difference exceeds a small tolerance.
window.__compare = async (a, b) => {
  const [left, right] = await Promise.all([loadImage(a), loadImage(b)])
  if (left.width !== right.width || left.height !== right.height) return 1
  const canvas = document.createElement('canvas')
  canvas.width = left.width
  canvas.height = left.height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(left, 0, 0)
  const one = context.getImageData(0, 0, canvas.width, canvas.height).data
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.drawImage(right, 0, 0)
  const two = context.getImageData(0, 0, canvas.width, canvas.height).data
  let changed = 0
  for (let index = 0; index < one.length; index += 4) {
    const delta = Math.max(Math.abs(one[index] - two[index]), Math.abs(one[index + 1] - two[index + 1]), Math.abs(one[index + 2] - two[index + 2]))
    if (delta > 24) changed += 1
  }
  return changed / (one.length / 4)
}

async function run() {
  const params = new URLSearchParams(location.search)
  const project = parseProject(await (await fetch(params.get('project')!)).text())
  const { width, height } = formats[project.format]
  const stage = document.getElementById('stage')!
  stage.style.width = width + 'px'
  stage.style.height = height + 'px'
  const host = document.getElementById('host') as HTMLDivElement
  const overlay = document.getElementById('overlay') as HTMLCanvasElement
  overlay.width = width
  overlay.height = height

  const assets = new Map<string, HTMLImageElement>()
  for (const url of new Set(artworkSources(project))) assets.set(url, await decodeOverlay(url))

  const createMap = project.view === 'flat'
    ? (await import('./map/flat')).createFlat
    : (await import('./map/flight')).createFlight
  const map = createMap(host, overlay, project)
  const last = frameCount(project) - 1
  const requested = (params.get('frames') ?? '0,mid,last').split(',').map(value =>
    value === 'last' ? last : value === 'mid' ? Math.floor(last / 2) : Math.min(last, Number(value)))

  const output = document.createElement('canvas')
  output.width = width
  output.height = height
  const context = output.getContext('2d', { alpha: false })!
  const frames: Record<number, string> = {}
  for (const frame of requested) {
    const draw = () => map.draw(frame, project, assets)
    await map.warmUp(draw)
    for (let attempt = 0; attempt < 600 && !map.isSettled(); attempt += 1) {
      draw()
      await new Promise(resolve => requestAnimationFrame(resolve))
    }
    draw()
    context.drawImage(map.canvas, 0, 0, width, height)
    context.drawImage(overlay, 0, 0, width, height)
    frames[frame] = output.toDataURL('image/png')
  }
  map.destroy()
  window.__snapshot = { frames, width, height }
}

run().catch(error => {
  window.__snapshot = { frames: {}, width: 0, height: 0, error: error instanceof Error ? error.stack ?? error.message : String(error) }
})
