import type { Cartesian2 } from 'cesium'
import { imageRange, imageTransitionFrames, type ImageLayer } from '../layers'
import { maxImageData } from '../artwork'
import type { Project } from '../project'

export type ImageAssets = ReadonlyMap<string, HTMLImageElement>

export async function decodeOverlay(data: string) {
  const image = new Image()
  image.src = data
  await image.decode()
  if (!image.naturalWidth || !image.naturalHeight || Math.max(image.naturalWidth, image.naturalHeight) > 1600) {
    throw new Error('An embedded image has unsupported dimensions.')
  }
  return image
}

export async function prepareOverlay(file: File) {
  if (!/\.(?:png|jpe?g|webp)$/i.test(file.name) || file.size > 12_000_000) {
    throw new Error('Choose a PNG, JPEG, or WebP image up to 12 MB.')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')!
    for (const size of [1280, 960, 640, 400]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const data = canvas.toDataURL('image/webp', 0.88)
      if (data.length <= maxImageData) {
        await decodeOverlay(data)
        return data
      }
    }
    throw new Error('This image is too large to embed. Try a smaller image.')
  } finally {
    bitmap.close()
  }
}

export function imagePlacement(layer: ImageLayer, image: HTMLImageElement, width: number, height: number,
  stop?: { x: number, y: number }) {
  if (layer.stop && !stop) return
  const imageWidth = layer.width / 100 * width
  const imageHeight = imageWidth * image.naturalHeight / image.naturalWidth
  const centerX = (stop?.x ?? 0) + layer.x / 100 * width
  const centerY = (stop?.y ?? 0) + layer.y / 100 * height
  return { x: centerX - imageWidth / 2, y: centerY - imageHeight / 2, width: imageWidth, height: imageHeight }
}

export function drawImageLayers(context: CanvasRenderingContext2D, project: Project, frame: number,
  stopPoints: Map<string, Cartesian2 | undefined>, assets: ImageAssets) {
  const { width, height } = context.canvas
  for (const layer of project.images) {
    const range = imageRange(project, layer)
    const image = assets.get(layer.data)
    if (!image || !range || frame < range.start || frame >= range.end) continue
    const placement = imagePlacement(layer, image, width, height, layer.stop ? stopPoints.get(layer.stop) : undefined)
    if (!placement) continue
    const transition = Math.min(imageTransitionFrames, Math.floor((range.end - range.start - 1) / 2))
    const entering = transition ? Math.min(1, (frame - range.start) / transition) : 1
    const exiting = transition ? Math.min(1, (range.end - 1 - frame) / transition) : 1
    const opacity = layer.opacity * (layer.enter === 'fade' ? entering : 1) * (layer.exit === 'fade' ? exiting : 1)
    const slide = ((layer.enter === 'slide' ? 1 - entering : 0) + (layer.exit === 'slide' ? 1 - exiting : 0)) * height * 0.06
    context.globalAlpha = opacity
    context.drawImage(image, placement.x, placement.y + slide, placement.width, placement.height)
  }
  context.globalAlpha = 1
}

export function createImageLayer(id: string, name: string, data: string, at: number, length: number): ImageLayer {
  return { id, name: name.replace(/\.[^.]+$/, '').trim().slice(0, 80) || 'Image', data,
    x: 77, y: 24, width: 23, opacity: 1, start: { kind: 'time', frame: at }, length, enter: 'fade', exit: 'fade' }
}
