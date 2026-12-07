import { useCallback, useRef, useState, type RefObject } from 'react'
import { artworkSources, maxTotalImageData } from '../../artwork'
import { defaultPinStyle, resolveTrigger } from '../../effects'
import { imageTransitionFrames, maxImages } from '../../layers'
import { createImageLayer, prepareOverlay } from '../../map/images'
import { fps, type Project } from '../../project'
import { frameCount } from '../../timeline'

export type ArtworkTarget = { kind: 'image' } | { kind: 'illustration' | 'pin', id: string }

type ImportContext = {
  projectRef: RefObject<Project | null>
  time: RefObject<number>
  onPause: () => void
  onApply: (next: Project, previewFrame?: number) => void
  onSelectImage: (id: string) => void
}

/**
 * Handles importing local PNG, JPEG, or WebP artwork for image layers, moving illustrations,
 * and custom stop pins, enforcing per-project embedded artwork limits.
 */
export function useArtworkImport() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [target, setTarget] = useState<ArtworkTarget>()
  const requestRef = useRef(0)

  const reset = useCallback(() => {
    requestRef.current += 1
    setLoading(false)
    setError('')
    setTarget(undefined)
  }, [])

  const clearError = useCallback(() => setError(''), [])

  async function importArtwork(file: File, nextTarget: ArtworkTarget = { kind: 'image' }, {
    projectRef, time, onPause, onApply, onSelectImage,
  }: ImportContext) {
    const request = ++requestRef.current
    setTarget(nextTarget)
    setLoading(true)
    setError('')
    onPause()
    try {
      const data = await prepareOverlay(file)
      if (request !== requestRef.current) return
      const current = projectRef.current!
      let next: Project
      let at = Math.min(time.current, frameCount(current) - 1)
      let imageId: string | undefined
      switch (nextTarget.kind) {
        case 'pin': {
          if (!current.stops.some(city => city.id === nextTarget.id)) return
          const pins = current.effects.pins
          const previous = Object.hasOwn(pins, nextTarget.id) ? pins[nextTarget.id] : undefined
          const pin = previous ? { ...previous, image: data } : { ...defaultPinStyle(nextTarget.id), size: 48, image: data }
          const start = resolveTrigger(current, pin.trigger)
          if (start !== undefined) at = pin.effect === 'static' ? start : start + pin.duration
          next = { ...current, effects: { ...current.effects, pins: { ...pins, [nextTarget.id]: pin } } }
          break
        }
        case 'illustration':
          if (!current.illustrations.some(layer => layer.id === nextTarget.id)) return
          next = {
            ...current,
            illustrations: current.illustrations.map(layer =>
              layer.id === nextTarget.id ? { ...layer, image: data } : layer),
          }
          break
        case 'image': {
          if (current.images.length >= maxImages) throw new Error('Remove an image layer before adding another.')
          const length = Math.min(fps * 3, frameCount(current) - at)
          const image = createImageLayer(crypto.randomUUID(), file.name, data, at, length)
          imageId = image.id
          next = { ...current, images: [...current.images, image] }
          at += Math.min(imageTransitionFrames, Math.floor((length - 1) / 2))
          break
        }
      }
      const bytes = artworkSources(next).reduce((sum, source) => sum + source.length, 0)
      if (bytes > maxTotalImageData) {
        throw new Error('This project is at its artwork storage limit. Remove some artwork or use a smaller file.')
      }
      if (imageId) onSelectImage(imageId)
      onApply(next, at)
    } catch (caught) {
      if (request === requestRef.current) {
        setError(caught instanceof Error ? caught.message : 'Couldn’t import this image.')
      }
    } finally {
      if (request === requestRef.current) setLoading(false)
    }
  }

  return { loading, error, target, reset, clearError, importArtwork }
}
