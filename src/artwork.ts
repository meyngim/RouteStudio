import type { Project } from './project'

export const maxImageData = 650_000
export const maxTotalImageData = 1_850_000

export function isEmbeddedImage(value: unknown): value is string {
  return typeof value === 'string' && value.length <= maxImageData
    && /^data:image\/(?:png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(value)
}

export function artworkSources({ images, illustrations, effects }: Pick<Project, 'images' | 'illustrations' | 'effects'>) {
  return [
    ...images.map(image => image.data),
    ...illustrations.flatMap(layer => layer.image ? [layer.image] : []),
    ...Object.values(effects.pins).flatMap(pin => pin.image ? [pin.image] : []),
  ]
}
