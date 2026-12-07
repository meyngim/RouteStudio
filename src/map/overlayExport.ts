import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js'
import { fileStem, formats, projectName, type Project } from '../project'
import { fps, frameCount, timecode } from '../timeline'
import type { Flight } from './flight'
import type { ImageAssets } from './images'

function canvasPngBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Could not encode transparent overlay frame.')),
      'image/png',
    )
  })
}

export async function exportTransparentOverlays(
  flight: Flight,
  overlay: HTMLCanvasElement,
  project: Project,
  images: ImageAssets,
  progress: (value: number) => void,
  signal?: AbortSignal,
) {
  const frames = frameCount(project)
  const { width, height } = formats[project.format]
  const cleanProject: Project = {
    ...project,
    mapStyle: { ...project.mapStyle, vignette: false },
  }

  const archive = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
  try {
    for (let frame = 0; frame < frames; frame += 1) {
      if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError')
      const drawFrame = () => flight.draw(frame, cleanProject, images)
      if (frame === 0 || frame % 15 === 0) await flight.warmUp(drawFrame)
      else drawFrame()

      const blob = await canvasPngBlob(overlay)
      const file = `Overlays-PNG/frame-${String(frame + 1).padStart(4, '0')}.png`
      await archive.add(file, new BlobReader(blob))
      if (frame % 4 === 0 || frame === frames - 1) {
        progress((frame + 1) / frames)
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      }
    }

    const readme = [
      'Route Studio · Transparent Overlay Sequence (PNG + Alpha)',
      `${projectName(project)} · ${width} × ${height} · ${fps} fps · ${timecode(frames)}`,
      '',
      'Import Overlays-PNG/ as an image sequence at 30 fps in CapCut, Premiere Pro, or DaVinci Resolve',
      'and place it on a video track above your base footage or rendered map.',
      '',
      `Project file: ${fileStem(project)}.route.json`,
    ].join('\n')
    await archive.add('README.txt', new TextReader(readme))
    await archive.add(`${fileStem(project)}.route.json`, new TextReader(JSON.stringify(project, null, 2)))
    const zip = await archive.close()
    progress(1)
    return zip
  } catch (error) {
    await archive.close().catch(() => {})
    throw error
  }
}
