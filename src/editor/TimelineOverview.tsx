import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { AudioLines, Flag, Image, Lock, Navigation, Palette, Plus, Route, Type, Video } from 'lucide-react'
import { cameraPresets, shotRange } from '../cameraTrack'
import { annotationFadeLength, annotationRange } from '../annotations'
import { illustrationRange } from '../illustrations'
import { imageRange, imageTransitionFrames } from '../layers'
import { resolveTrigger } from '../effects'
import { getGeography } from '../map/geography'
import { activeStops, type Project } from '../project'
import { automaticTravelLeadIn, fps, frameCount, maxCues, routeTimeline, timecode, type Cue } from '../timeline'
import { Waveform, type useNarration } from './Narration'

const lanes = {
  route: { label: 'Route', icon: Route }, camera: { label: 'Camera', icon: Video },
  voiceover: { label: 'Voiceover', icon: AudioLines }, graphics: { label: 'Graphics', icon: Palette }, images: { label: 'Images', icon: Image },
  motion: { label: 'Motion', icon: Navigation }, annotation: { label: 'Text', icon: Type },
} as const
type Lane = keyof typeof lanes
export type TimelinePanel = Exclude<Lane, 'graphics'>

function timelineTicks(frames: number, zoom: number) {
  const step = ([0.5, 1, 2, 5, 10, 15, 30].map(seconds => seconds * fps))
    .find(interval => frames / interval <= 7 * zoom) ?? 30 * fps
  return Array.from({ length: Math.max(1, Math.floor((frames - step * 0.55) / step) + 1) }, (_, index) => index * step)
}

function placeClips<T extends { start: number, end: number }>(items: T[]) {
  const ends: number[] = []
  const clips = items.sort((a, b) => a.start - b.start).map(clip => {
    const available = ends.findIndex(end => end <= clip.start)
    const row = available === -1 ? ends.length : available
    ends[row] = clip.end
    return { ...clip, row }
  })
  return { clips, rows: ends.length }
}

export function TimelineOverview({ project, position, narration, voiceoverStart, ready, busy, onSeek, onOpen, onImport, onAddCue, onMoveCue, onImage, onMotion, onAnnotation }: {
  project: Project, position: number, narration: ReturnType<typeof useNarration>['narration'],
  voiceoverStart: number, ready: boolean, busy: boolean, onSeek: (frame: number) => void,
  onImage: (id: string, frame: number) => void, onMotion: (id: string, frame: number) => void,
  onAnnotation: (id: string, frame: number) => void,
  onOpen: (lane: Lane) => void, onImport: () => void, onAddCue: () => void, onMoveCue: (cue: Cue, frame: number) => void,
}) {
  const [zoom, setZoom] = useState(1)
  const [areaNames, setAreaNames] = useState<ReadonlyMap<string, string>>()
  const hasRaisedAreas = Object.keys(project.land).length > 0
  const [snap, setSnap] = useState(true)
  const [drag, setDrag] = useState<{ id: string, frame: number }>()
  const gesture = useRef<{ x: number, moved: boolean }>(null)
  const suppressClick = useRef(false)
  const scroll = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const timeline = routeTimeline(project)
  const frames = frameCount(project)
  const stops = activeStops(project)
  const percent = (frame: number) => 100 * frame / frames + '%'
  const span = (start: number, end: number) => ({ left: percent(start), width: percent(end - start) })
  const route = stops.slice(1).map((city, index) => ({
    title: stops[index].name + ' → ' + city.name,
    start: timeline?.legs[index].departure ?? (index === 0 ? Math.floor(frames * automaticTravelLeadIn) + 1
      : resolveTrigger(project, { kind: 'arrival', id: stops[index].id }) ?? 0),
    end: timeline?.legs[index].arrival ?? resolveTrigger(project, { kind: 'arrival', id: city.id }) ?? frames,
  }))
  const shots = (timeline?.shots ?? []).map(shot =>
    ({ id: shot.id, title: cameraPresets[shot.preset], ...shotRange(shot, timeline!.cues) }))
  const { clips: imageClips, rows: imageRows } = placeClips(project.images.flatMap(image => {
    const range = imageRange(project, image)
    return range ? [{ id: image.id, name: image.name, ...range }] : []
  }))
  const { clips: motionClips, rows: motionRows } = placeClips(project.illustrations.flatMap(layer => {
    const range = illustrationRange(project, layer)
    return range ? [{ id: layer.id, name: layer.name, ...range }] : []
  }))
  const { clips: annotationClips, rows: annotationRows } = placeClips(project.annotations.flatMap(layer => {
    const range = annotationRange(project, layer)
    return range ? [{ id: layer.id, name: layer.text, ...range,
      preview: range.start + (layer.fade ? annotationFadeLength(range.end - range.start) : 0) }] : []
  }))
  const graphics = new Map<number, string[]>()
  for (const [id, style] of [...Object.entries(project.effects.countries), ...Object.entries(project.effects.pins)]) {
    const isPin = 'callout' in style
    const city = stops.find(stop => isPin ? stop.id === id : stop.code === id)
    if (isPin && !city) continue
    const at = resolveTrigger(project, style.trigger)
    if (at === undefined) continue
    const name = isPin ? city!.name + ' pin' : city?.country ?? id
    graphics.set(at, [...(graphics.get(at) ?? []), name])
  }
  for (const [code, style] of Object.entries(project.land)) {
    const at = resolveTrigger(project, style.trigger)
    if (at === undefined) continue
    const name = style.outline?.name ?? stops.find(stop => stop.code === code)?.country ?? areaNames?.get(code) ?? code
    graphics.set(at, [...(graphics.get(at) ?? []), name + ' rise'])
  }
  const cues = new Map<number, NonNullable<typeof timeline>['cues']>()
  for (const cue of timeline?.cues ?? []) cues.set(cue.frame, [...(cues.get(cue.frame) ?? []), cue])


  useEffect(() => {
    if (!hasRaisedAreas) return
    let current = true
    void getGeography().then(({ labels }) => {
      if (current) setAreaNames(new Map(labels.filter(label => label.kind !== 'cities')
        .map(label => [label.kind === 'countries' ? label.id.slice(8) : label.id, label.name])))
    }, () => { /* The markers still work with area codes. */ })
    return () => { current = false }
  }, [hasRaisedAreas])

  useEffect(() => {
    const viewport = scroll.current!
    const x = position / frames * plot.current!.offsetWidth
    if (x < viewport.scrollLeft || x > viewport.scrollLeft + viewport.clientWidth - 2) {
      viewport.scrollLeft = x - viewport.clientWidth * 0.35
    }
  }, [position, frames, zoom])

  function atPointer(event: PointerEvent, ignoredCue?: string) {
    const bounds = plot.current!.getBoundingClientRect()
    const frame = Math.max(0, Math.min(frames - 1, Math.round((event.clientX - bounds.left) / bounds.width * frames)))
    if (!snap || !timeline) return frame
    const targets = [0, frames - 1, ...timeline.legs.flatMap(leg => [leg.departure, leg.arrival]),
      ...timeline.cues.filter(cue => cue.id !== ignoredCue).map(cue => cue.frame)]
    const closest = targets.reduce((best, target) => Math.abs(target - frame) < Math.abs(best - frame) ? target : best)
    return Math.abs(closest - frame) * bounds.width / frames <= 8 ? closest : frame
  }

  return <section className="timeline-overview" aria-label="Timeline overview">
    <div className="overview-toolbar">
      <h2>Timeline</h2>
      <span className="overview-time">{timecode(position)} <span>/ {timecode(frames)}</span></span>
      {timeline && <>
        <label className="overview-snap"><input type="checkbox" checked={snap} onChange={event => setSnap(event.target.checked)} />
          <span>Snap</span></label>
        <button type="button" className="secondary-button add-timeline-cue" aria-keyshortcuts="M" title="Add cue (M)"
          disabled={!ready || timeline.cues.length >= maxCues} onClick={onAddCue}><Plus size={14} /> Add cue</button>
      </>}
      <label className="overview-zoom"><span>Zoom</span> <select aria-label="Timeline zoom" value={zoom} onChange={event => setZoom(Number(event.target.value))}>
        <option value={1}>Fit</option><option value={2}>2×</option><option value={4}>4×</option>
      </select></label>
    </div>
    <div className="timeline-tracks">
      <div className="track-names">
        <div className="track-ruler-label">Timecode</div>
        {Object.entries(lanes).map(([lane, { label, icon: Icon }]) => (
          <button type="button" key={lane} onClick={() => onOpen(lane as Lane)} aria-label={'Open ' + label.toLowerCase() + ' controls'}>
            <Icon size={15} /><span>{label}</span>
          </button>
        ))}
      </div>
      <div className="track-scroll" ref={scroll}>
        <div className="track-plot" ref={plot} style={{ width: zoom * 100 + '%' }}
          onPointerDown={event => {
            if (!ready || event.button !== 0 || (event.target as Element).closest('button')) return
            event.currentTarget.setPointerCapture(event.pointerId)
            onSeek(atPointer(event))
          }}
          onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId) && event.target === event.currentTarget) onSeek(atPointer(event)) }}>
          <div className="track-ruler">
            {timelineTicks(frames, zoom).map(at => <span key={at} style={{ left: percent(at) }}>{timecode(at)}</span>)}
            {[...cues].map(([at, group]) => {
              const names = group.map(cue => cue.name).join(', ')
              const cue = group.length === 1 ? group[0] : undefined
              const draggable = cue && !cue.locked
              return <button key={at} type="button" className="track-cue"
                style={{ left: percent(cue && drag?.id === cue.id ? drag.frame : at) }}
                disabled={!ready} title={names + ' · ' + timecode(at)} aria-label={'Jump to cue ' + names}
                onPointerDown={event => {
                  suppressClick.current = false
                  if (!draggable || event.button !== 0) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  gesture.current = { x: event.clientX, moved: false }
                }}
                onPointerMove={event => {
                  const start = gesture.current
                  if (!draggable || !start || (!start.moved && Math.abs(start.x - event.clientX) < 4)) return
                  start.moved = true
                  const frame = atPointer(event, cue.id)
                  setDrag({ id: cue.id, frame })
                  onSeek(frame)
                }}
                onPointerUp={event => {
                  if (draggable && gesture.current?.moved) {
                    suppressClick.current = true
                    onMoveCue(cue, atPointer(event, cue.id))
                  }
                  gesture.current = null
                  setDrag(undefined)
                }}
                onPointerCancel={() => { gesture.current = null; setDrag(undefined) }}
                onClick={event => {
                  if (suppressClick.current && event.detail > 0) {
                    suppressClick.current = false
                    return
                  }
                  onSeek(at)
                  onOpen('route')
                }}>
                {group.every(cue => cue.locked) ? <Lock size={12} /> : <Flag size={12} />}
              </button>
            })}
          </div>
          <div className="track-lane">
            {route.length ? route.map(({ title, start, end }) => <button type="button" key={title} disabled={!ready}
              className="track-clip route-clip" style={span(start, end)} title={title}
              onClick={() => { onSeek(start); onOpen('route') }}>{title}</button>)
              : <div className="track-clip route-clip reveal-clip">{stops[0].country} reveal</div>}
          </div>
          <div className="track-lane">
            {shots.length ? shots.map(({ id, title, start, end }) => <button type="button" key={id} disabled={!ready}
              className="track-clip camera-clip" style={span(start, end)} title={title}
              onClick={() => { onSeek(start); onOpen('camera') }}>{title}</button>)
              : <button type="button" className="track-empty" onClick={() => onOpen('camera')}>Automatic camera</button>}
          </div>
          <div className="track-lane voice-track">
            {narration ? <Waveform narration={narration} start={voiceoverStart} frames={frames} />
              : <button type="button" className="track-empty" disabled={busy} onClick={onImport}>Import voiceover</button>}
          </div>
          <div className="track-lane graphics-track">
            {graphics.size ? [...graphics].map(([at, names]) => <button key={at} type="button" disabled={!ready}
              className="effect-marker" style={{ left: percent(at) }}
              title={names.join(', ') + ' · ' + timecode(at)} aria-label={'Jump to graphics at ' + timecode(at) + ', ' + names.join(', ')}
              onClick={() => { onSeek(at); onOpen('graphics') }} />)
              : <button type="button" className="track-empty" onClick={() => onOpen('graphics')}>Add a country effect or pin</button>}
          </div>
          <div className="track-lane image-track">
            {imageClips.length ? imageClips.map(({ id, name, start, end, row }) =>
              <button type="button" className="track-clip image-clip" disabled={!ready} key={id}
                style={{ ...span(start, end), top: (row / imageRows) * 100 + '%', height: 100 / imageRows + '%' }}
                title={name + ' · ' + timecode(start) + ' to ' + timecode(end)}
                onClick={() => onImage(id, start + Math.min(imageTransitionFrames, Math.floor((end - start - 1) / 2)))}>{name}</button>)
              : <button type="button" className="track-empty" onClick={() => onOpen('images')}>Add timed images</button>}
          </div>
          <div className="track-lane">
            {motionClips.length ? motionClips.map(({ id, name, start, end, row }) =>
              <button type="button" className="track-clip motion-clip" disabled={!ready} key={id}
                style={{ ...span(start, end), top: (row / motionRows) * 100 + '%', height: 100 / motionRows + '%' }}
                title={name + ' · ' + timecode(start) + ' to ' + timecode(end)}
                onClick={() => onMotion(id, start)}>{name}</button>)
              : <button type="button" className="track-empty" onClick={() => onOpen('motion')}>Add a moving illustration</button>}
          </div>
          <div className="track-lane">
            {annotationClips.length ? annotationClips.map(({ id, name, start, end, row, preview }) =>
              <button type="button" className="track-clip annotation-clip" disabled={!ready} key={id}
                style={{ ...span(start, end), top: (row / annotationRows) * 100 + '%', height: 100 / annotationRows + '%' }}
                title={name + ' · ' + timecode(start) + ' to ' + timecode(end)}
                onClick={() => onAnnotation(id, preview)}>{name}</button>)
              : <button type="button" className="track-empty" onClick={() => onOpen('annotation')}>Add map text</button>}
          </div>
          <div className="overview-playhead" style={{ left: percent(position) }} aria-hidden="true" />
        </div>
      </div>
    </div>
  </section>
}
