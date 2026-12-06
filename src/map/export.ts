import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeVideo } from 'mediabunny'
import { fps, formats, type Project } from '../project'
import { frameCount } from '../timeline'
import type { Flight } from './flight'

export async function exportFlight(flight: Flight, overlay: HTMLCanvasElement, project: Project, progress: (value: number) => void) {
  const { width, height } = formats[project.format]
  const settings = { width, height, bitrate: 10_000_000 }
  if (typeof VideoEncoder === 'undefined' || !await canEncodeVideo('avc', settings)) {
    throw new Error('H.264 encoding is unavailable in this browser. Open the studio in desktop Chrome and try again.')
  }

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { alpha: false })!
  const target = new BufferTarget()
  const output = new Output({ target, format: new Mp4OutputFormat({ fastStart: 'in-memory' }) })
  const source = new CanvasSource(canvas, { codec: 'avc', bitrate: settings.bitrate, keyFrameInterval: 1 })
  output.addVideoTrack(source, { frameRate: fps })
  await output.start()

  try {
    const frames = frameCount(project)
    for (let frame = 0; frame < frames; frame += 1) {
      const time = frame / fps
      const drawFrame = () => flight.draw(frame, project)
      if (frame % 15 === 0) await flight.warmUp(drawFrame)
      else drawFrame()
      context.drawImage(flight.canvas, 0, 0, width, height)
      context.drawImage(overlay, 0, 0)
      await source.add(time, 1 / fps)
      if (frame % 6 === 0) {
        progress((frame + 1) / frames)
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
