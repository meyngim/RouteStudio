import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js'
import { imageRange, imageTransitionFrames } from '../layers'
import { fileStem, formats, projectName, type Project } from '../project'
import { fps, frameCount, routeTimeline, timecode } from '../timeline'
import { createVideoExporter, type FrameRange } from './export'
import type { Flight } from './flight'
import { imagePlacement, type ImageAssets } from './images'

function csv(rows: (string | number)[][]) {
  // A cue or image name can begin with a spreadsheet formula character.
  const cell = (value: string | number) => {
    if (typeof value === 'number') return String(value)
    const safe = /^[\s]*[=+\-@]/u.test(value) ? "'" + value : value
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + rows.map(row => rows[0].map((_, i) => cell(row[i] ?? '')).join(',')).join('\r\n') + '\r\n'
}

function timing(range?: FrameRange) {
  return range ? [range.start, range.end, timecode(range.start), timecode(range.end), range.end - range.start] : ['', '', '', '', '']
}

function numberTag(index: number) {
  return String(index + 1).padStart(3, '0')
}

function canvasPng(canvas: HTMLCanvasElement, image: HTMLImageElement,
  x: number, y: number, width: number, height: number, opacity = 1) {
  const context = canvas.getContext('2d')!
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.globalAlpha = opacity
  context.drawImage(image, x, y, width, height)
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(file => file ? resolve(file) : reject(new Error('An overlay could not be exported as PNG.')), 'image/png')
  })
}

function instructions(project: Project, clips: number, overlays: number, projectFile: string) {
  const { width, height } = formats[project.format]
  const citations = [
    ...project.zones.filter(z => z.source || z.asOf).map(z =>
      `- Zone "${z.name}": ${z.source || 'Unspecified source'}${z.asOf ? ' (as of ' + z.asOf + ')' : ''}`),
    ...project.overlays.flatMap(o => o.kind === 'source' ? [`- ${o.text}`] : []),
    ...(project.editorial.disclaimer ? [`- Disclaimer: ${project.editorial.disclaimer}`] : []),
  ]
  return [
    'Route Studio · CapCut edit pack',
    projectName(project),
    width + ' × ' + height + ' · ' + fps + ' fps · ' + timecode(frameCount(project)),
    '',
    '1. Extract this ZIP and open timing.csv or view it in a spreadsheet.',
    '2. Set the CapCut project to the source aspect ratio and use a 30 fps timeline.',
    '3. Import the ' + clips + ' MP4 file(s) from Map. Put them on V1 in numbered order with no gaps or transitions.',
    '   In CapCut Desktop, you can select the numbered MP4s in order in the media bin and use New timeline with selected item.',
    ...(overlays ? [
      '4. Import each Image row’s File from timing.csv. Use its suggested track above V1 and set its start and out.',
      '   CapCut may give a still image a default duration. Trim it to Duration frames, using the Out timecode for the first frame without the image.',
      '   A positioned PNG contains the placement and opacity at its reference frame. Keep the full PNG at 100% scale with X and Y at 0 to preserve that placement.',
      '   The Artwork source PNG preserves the imported framing and alpha. Use it to position or resize the artwork around its center, then set its timeline opacity.',
      '   Apply any fade or slide in CapCut using the incoming/outgoing frame counts. Stop-linked images use a still reference. For movement during a shot, keyframe the Artwork PNG in CapCut.',
    ] : []),
    '',
    'Frame numbers start at zero. Out is the first frame after the clip, and Duration frames is Out minus In.',
    'CapCut Desktop can show an extra hours field. For example, 00:10:00 in the timing sheet is 00:00:10:00 in CapCut.',
    'The map track contains the route, camera moves, text callouts, stop pins, and moving illustrations. Timed images from the Images track are separate.',
    'Map clips are silent. Import your original narration separately and align it with the cue rows.',
    'Open ' + projectFile + ' in Route Studio to revise the map, images, or cue timing.',
    ...(citations.length ? ['', 'Editorial sources & disclaimers:', ...citations] : []),
    '',
  ].join('\n')
}

export async function exportEditPack(flight: Flight, overlay: HTMLCanvasElement, project: Project,
  images: ImageAssets, progress: (value: number) => void, signal?: AbortSignal) {
  const frames = frameCount(project)
  const { width, height } = formats[project.format]
  const cues = [...(routeTimeline(project)?.cues ?? [])].sort((a, b) => a.frame - b.frame)
  const cuts = [...new Set([0, ...cues.map(cue => cue.frame), frames])]
  const ranges = cuts.slice(1).map((end, index) => ({ start: cuts[index], end }))
  const imageEntries = project.images.map((layer, index) => {
    const image = images.get(layer.data)
    if (!image) throw new Error('An overlay is unavailable. Remove it or reopen the project before exporting.')
    const range = imageRange(project, layer)
    const ramp = range ? Math.min(imageTransitionFrames, Math.floor((range.end - range.start - 1) / 2)) : 0
    return { layer, image, range, ramp, track: index + 2, tag: numberTag(index),
      reference: undefined as { frame: number, placement: NonNullable<ReturnType<typeof imagePlacement>> } | undefined }
  })

  const archive = new ZipWriter(new BlobWriter('application/zip'), { level: 0, useWebWorkers: false })
  const rows: (string | number)[][] = [[
    'Type', 'Name', 'Track', 'File', 'Artwork source', 'In frame', 'Out frame (exclusive)', 'In timecode', 'Out timecode', 'Duration frames',
    'Placement reference frame', 'Center X (%)', 'Center Y (%)', 'Width (%)', 'Opacity (%)',
    'Entrance', 'Entrance frames', 'Exit', 'Exit frames', 'Anchor', 'Notes',
  ]]

  const render = await createVideoExporter(flight, overlay, { ...project, images: [] }, images)
  function recordPlacements(frame: number) {
    for (const entry of imageEntries) {
      const { layer, range, image, ramp } = entry
      if (!range || entry.reference || frame < range.start + (layer.enter === 'none' ? 0 : ramp) || frame >= range.end) continue
      const placement = imagePlacement(layer, image, width, height, layer.stop ? flight.stopPoint(layer.stop) : undefined)
      if (!placement || placement.x + placement.width <= 0 || placement.y + placement.height <= 0
        || placement.x >= width || placement.y >= height) continue
      entry.reference = { frame, placement }
    }
  }

  for (const [index, range] of ranges.entries()) {
    if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError')
    const file = 'Map/' + numberTag(index) + '-' + timecode(range.start).replaceAll(':', '-') + '.mp4'
    const video = await render(range, frame => progress(frame / frames * 0.95), recordPlacements, signal)
    await archive.add(file, new BlobReader(video))
    const names = cues.filter(cue => cue.frame === range.start).map(cue => cue.name)
    rows.push(['Video', names.join(' / ') || 'Opening', 'V1', file, '', ...timing(range)])
  }

  const png = document.createElement('canvas')
  for (const { layer, image, range, ramp, reference, track, tag } of imageEntries) {
    if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError')
    const sourceFile = 'Artwork/' + tag + '-source.png'
    png.width = image.naturalWidth
    png.height = image.naturalHeight
    await archive.add(sourceFile, new BlobReader(await canvasPng(png, image, 0, 0, png.width, png.height)))
    let positioned = ''
    if (reference) {
      const { x, y, width: w, height: h } = reference.placement
      png.width = width
      png.height = height
      positioned = 'Overlays/' + tag + '-positioned.png'
      await archive.add(positioned, new BlobReader(await canvasPng(png, image, x, y, w, h, layer.opacity)))
    }
    const x = reference ? Number(((reference.placement.x + reference.placement.width / 2) / width * 100).toFixed(3)) : layer.stop ? '' : layer.x
    const y = reference ? Number(((reference.placement.y + reference.placement.height / 2) / height * 100).toFixed(3)) : layer.stop ? '' : layer.y
    const anchor = layer.stop ? project.stops.find(city => city.id === layer.stop)?.name ?? layer.stop : 'Screen'
    const note = !range ? 'Start trigger is unavailable. This file is unscheduled.'
      : positioned ? '' : 'Image is outside the visible map during its assigned range. Place the source manually.'
    rows.push(['Image', layer.name, 'V' + track, positioned || sourceFile, sourceFile, ...timing(range),
      reference?.frame ?? '', x, y, layer.width, Number((layer.opacity * 100).toFixed(2)),
      layer.enter, layer.enter === 'none' ? 0 : ramp, layer.exit, layer.exit === 'none' ? 0 : ramp, anchor, note])
  }

  for (const cue of cues) rows.push(['Cue', cue.name, '', '', '', cue.frame, '', timecode(cue.frame)])
  for (const zone of project.zones) {
    if (zone.source || zone.asOf) {
      rows.push(['Source', zone.name, '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', zone.asOf, zone.source])
    }
  }
  for (const ov of project.overlays) {
    if (ov.kind === 'source') rows.push(['Source', ov.text])
  }
  if (project.editorial.disclaimer) rows.push(['Disclaimer', project.editorial.disclaimer])
  const projectFile = fileStem(project) + '.route.json'
  await archive.add('START-HERE.txt', new TextReader(instructions(project, ranges.length, imageEntries.length, projectFile)))
  await archive.add('timing.csv', new TextReader(csv(rows)))
  await archive.add(projectFile, new TextReader(JSON.stringify(project, null, 2)))
  const blob = await archive.close()
  progress(1)
  return blob
}
