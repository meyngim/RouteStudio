import { useEffect, useRef, useState, type RefObject } from 'react'
import { activeStops, type Project } from '../../project'
import type { Flight } from '../../map/flight'
import type { ImageAssets } from '../../map/images'

/**
 * Owns the map renderer lifecycle. The renderer is recreated only when geometry that it
 * bakes in at creation changes (route, paths, view, country border widths, raised land).
 */
export function useMapRenderer({ host, overlay, project, projectRef, time, imageAssets }: {
  host: RefObject<HTMLDivElement | null>, overlay: RefObject<HTMLCanvasElement | null>,
  project: Project, projectRef: RefObject<Project | null>, time: RefObject<number>, imageAssets: ImageAssets,
}) {
  const map = useRef<Flight | null>(null)
  const imageAssetRef = useRef(imageAssets)
  const [ready, setReady] = useState(false)
  const [mapError, setMapError] = useState('')

  useEffect(() => { imageAssetRef.current = imageAssets }, [imageAssets])

  const routeKey = JSON.stringify([project.preset, activeStops(project)])
  const pathGeometry = JSON.stringify(project.routePaths)
  const countryGeometry = project.view === 'globe'
    ? JSON.stringify(Object.entries(project.effects.countries).map(([code, style]) => [code, style.width]).sort())
    : ''
  const landGeometry = project.view === 'globe'
    ? JSON.stringify(Object.keys(project.land).sort().map(id => [id, project.land[id].outline?.ring]))
    : ''

  useEffect(() => {
    let disposed = false
    let current: Flight | undefined
    setMapError('')
    setReady(false)
    const renderer = project.view === 'flat'
      ? import('../../map/flat').then(module => module.createFlat)
      : import('../../map/flight').then(module => module.createFlight)
    void renderer.then(async createMap => {
      if (disposed) return
      current = createMap(host.current!, overlay.current!, projectRef.current!)
      map.current = current
      await current.warmUp(() => current!.draw(time.current, projectRef.current!, imageAssetRef.current))
      if (!disposed) setReady(true)
    }).catch(error => {
      if (!disposed) setMapError(error instanceof Error ? error.message : 'The map could not start in this browser.')
    })
    return () => {
      disposed = true
      current?.destroy()
      map.current = null
    }
  }, [routeKey, pathGeometry, project.view, countryGeometry, landGeometry])

  /** Report a render failure: shows the message over the preview and stops playback. */
  function fail(message: string) {
    setMapError(message)
    setReady(false)
  }

  return { map, ready, mapError, fail, routeKey }
}
