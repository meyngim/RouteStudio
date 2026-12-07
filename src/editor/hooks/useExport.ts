import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { downloadFile, fileStem, type Project } from '../../project'
import type { Flight } from '../../map/flight'
import type { ImageAssets } from '../../map/images'
import { strings } from '../../strings'

export type ExportKind = 'mp4' | 'pack' | 'alpha'

type ExportContext = {
  map: RefObject<Flight | null>
  overlay: RefObject<HTMLCanvasElement | null>
  project: Project
  assets: ImageAssets
  canExport: boolean
  onStart: () => void
  onMessage: (message: string) => void
}

/**
 * Owns MP4, CapCut edit-pack, and transparent overlay sequence export state, cancellation, and download URL lifecycle.
 */
export function useExport() {
  const [exportKind, setExportKind] = useState<ExportKind>()
  const [progress, setProgress] = useState(0)
  const [download, setDownload] = useState<{ url: string, name: string }>()
  const controllerRef = useRef<AbortController | null>(null)
  const busy = exportKind !== undefined

  useEffect(() => () => {
    if (download) URL.revokeObjectURL(download.url)
  }, [download])

  const clearDownload = useCallback(() => setDownload(undefined), [])

  const cancelExport = useCallback(() => {
    controllerRef.current?.abort()
  }, [])

  async function exportVideo(kind: ExportKind, { map, overlay, project, assets, canExport, onStart, onMessage }: ExportContext) {
    if (!map.current || !overlay.current || busy || !canExport) return
    const current = map.current
    const canvas = overlay.current
    const controller = new AbortController()
    controllerRef.current = controller
    onStart()
    setExportKind(kind)
    setProgress(0)
    onMessage('')
    setDownload(undefined)
    try {
      const exportMedia = kind === 'pack'
        ? (await import('../../map/editPack')).exportEditPack
        : kind === 'alpha'
          ? (await import('../../map/overlayExport')).exportTransparentOverlays
          : (await import('../../map/export')).exportFlight
      const file = await exportMedia(current, canvas, project, assets, setProgress, controller.signal)
      const suffix = kind === 'pack'
        ? '-capcut-edit-pack.zip'
        : kind === 'alpha'
          ? '-overlays-png.zip'
          : '-' + project.format + '.mp4'
      const name = fileStem(project) + suffix
      const url = downloadFile(file, name)
      setDownload({ url, name })
      onMessage(
        kind === 'pack'
          ? strings.status.packReady
          : kind === 'alpha'
            ? 'Transparent overlay PNG sequence ready.'
            : strings.status.mp4Ready,
      )
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        onMessage('Export cancelled.')
      } else {
        onMessage(error instanceof Error ? error.message : strings.status.exportFailed)
      }
    } finally {
      controllerRef.current = null
      setExportKind(undefined)
    }
  }

  return { exportKind, busy, progress, download, clearDownload, cancelExport, exportVideo }
}
