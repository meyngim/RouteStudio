import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny'
import { fps, formats, type Project } from '../project'
import { frameCount } from '../timeline'
import type { ImageAssets } from './images'
import type { Flight } from './flight'

export type FrameRange = { start: number, end: number }

export async function createVideoExporter(flight: Flight, overlay: HTMLCanvasElement, project: Project, images: ImageAssets) {
  const { width, height } = formats[project.format]
  const settings = { width, height, bitrate: 10_000_000 }
  if (typeof VideoEncoder === 'undefined' || !await canEncodeVideo('avc', settings)) {
    throw new Error('H.264 encoding is unavailable in this browser. Open the studio in desktop Chrome and try again.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })!

  return async function render({ start, end }: FrameRange, progress: (frame: number) => void, onFrame?: (frame: number) => void, signal?: AbortSignal) {
    const target = new BufferTarget()
    const output = new Output({ target, format: new Mp4OutputFormat({ fastStart: 'in-memory' }) })
    const source = new CanvasSource(canvas, { codec: 'avc', bitrate: settings.bitrate, keyFrameInterval: 1 })
    output.addVideoTrack(source, { frameRate: fps })
    await output.start()
    try {
      for (let frame = start; frame < end; frame += 1) {
        if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError')
        const drawFrame = () => flight.draw(frame, project, images)
        if (frame === start || frame % 15 === 0) await flight.warmUp(drawFrame)
        else drawFrame()
        onFrame?.(frame)
        context.drawImage(flight.canvas, 0, 0, width, height)
        context.drawImage(overlay, 0, 0, width, height)
        await source.add((frame - start) / fps, 1 / fps)
        if (frame % 6 === 0 || frame === end - 1) {
          progress(frame + 1)
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
        }
      }
      source.close()
      await output.finalize()
    } catch (error) {
      await output.cancel()
      throw error
    }
    if (!target.buffer) throw new Error('The video encoder did not return a file.')
    return new Blob([target.buffer], { type: 'video/mp4' })
  }
}

export async function exportFlight(flight: Flight, overlay: HTMLCanvasElement, project: Project, images: ImageAssets,
  progress: (value: number) => void, signal?: AbortSignal) {
  const render = await createVideoExporter(flight, overlay, project, images)
  const frames = frameCount(project)
  return render({ start: 0, end: frames }, frame => progress(frame / frames), undefined, signal)
}
