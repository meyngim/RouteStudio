import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { AudioLines, Check, Crosshair, Flag, Image, Link2, Lock, Navigation, Palette, Pause, Play, Plus, RotateCcw, Route, Sparkles, StepBack, StepForward, Trash2, Type, Unlink2, Video, X } from 'lucide-react'
import { cameraPresets, keyFrame, shotRange, type CameraPreset } from '../cameraTrack'
import { annotationFadeLength, annotationRange } from '../annotations'
import { illustrationRange } from '../illustrations'
import { imageRange, imageTransitionFrames } from '../layers'
import { arrowRange, overlayLabel, overlayRange, strikeRange } from '../newsLayers'
import { rangeRingRange, unitRange, zoneRange } from '../newsPack2'
import { resolveTrigger, type Trigger } from '../effects'
import { getGeography } from '../map/geography'
import { activeStops, type Project } from '../project'
import { automaticTravelLeadIn, fps, frameCount, maxCues, routeTimeline, timecode, type Cue } from '../timeline'
import { strings } from '../strings'
import type { Selection } from './state/selection'
import { peaksPerSecond, Waveform, type useNarration } from './Narration'
import { detectVoiceoverPauses } from './silenceDetection'
import { getClipTrigger, type ClipEdit, type ClipTarget } from './timelineActions'

export type TimelinePanel = 'route' | 'camera' | 'voiceover' | 'images' | 'motion' | 'annotation'

type GraphicItem = {
  key: string
  at: number
  label: string
  selection: NonNullable<Selection>
  target: ClipTarget
  linked: boolean
}

type ClipDragState = {
  key: string
  target: ClipTarget
  mode: 'move' | 'trim-left' | 'trim-right'
  startX: number
  moved: boolean
  origStart: number
  origEnd: number
  start: number
  end: number
  minStart: number
  maxEnd: number
  minDuration: number
  snapFrame?: number
}

type KeyDragState = {
  shotId: string
  keyIndex: number
  startX: number
  moved: boolean
  frame: number
  snapFrame?: number
}

type LinkPromptState = {
  edit: ClipEdit
  trigger: Trigger
  label: string
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function timelineTicks(frames: number, zoom: number) {
  const step = ([0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30].map(seconds => Math.max(1, Math.round(seconds * fps))))
    .find(interval => frames / interval <= 8 * zoom) ?? 30 * fps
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

export function TimelineOverview({
  project, position, playing, narration, voiceoverStart, ready, busy, selection,
  onSeek, onTogglePlay, onSelect, onImportVoiceover, onAddCue, onMoveCue,
  onAddEffect, onAddImage, onAddMotion, onAddText, onAddNews,
  onEditClip, onRetimeCameraKey, onAddCameraShotAt, onChangeCameraPreset, onDeleteCameraShot, onAcceptPauseCues,
}: {
  project: Project
  position: number
  playing: boolean
  narration: ReturnType<typeof useNarration>['narration']
  voiceoverStart: number
  ready: boolean
  busy: boolean
  selection: Selection
  onSeek: (frame: number) => void
  onTogglePlay: () => void
  onSelect: (next: Selection, frame?: number) => void
  onImportVoiceover: () => void
  onAddCue: () => void
  onMoveCue: (cue: Cue, frame: number) => void
  onAddEffect: () => void
  onAddImage: () => void
  onAddMotion: () => void
  onAddText: () => void
  onAddNews: () => void
  onEditClip: (edit: ClipEdit, options?: { moveCueId?: string, unlinkTrigger?: boolean }) => void
  onRetimeCameraKey: (shotId: string, keyIndex: number, frame: number) => void
  onAddCameraShotAt: (frame: number) => void
  onChangeCameraPreset: (shotId: string, preset: CameraPreset) => void
  onDeleteCameraShot: (shotId: string) => void
  onAcceptPauseCues: (frames: number[]) => void
}) {
  const [zoom, setZoom] = useState(1)
  const [areaNames, setAreaNames] = useState<ReadonlyMap<string, string>>()
  const hasRaisedAreas = Object.keys(project.land).length > 0
  const [snap, setSnap] = useState(true)
  const [drag, setDrag] = useState<{ id: string, frame: number }>()
  const [clipDrag, setClipDrag] = useState<ClipDragState>()
  const [keyDrag, setKeyDrag] = useState<KeyDragState>()
  const [linkPrompt, setLinkPrompt] = useState<LinkPromptState>()
  const [cameraMenu, setCameraMenu] = useState<{ shotId: string, x: number, y: number }>()
  const [proposedPauses, setProposedPauses] = useState<{ frame: number, accepted: boolean }[] | null>(null)
  const gesture = useRef<{ x: number, moved: boolean }>(null)
  const suppressClick = useRef(false)
  const scroll = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)

  const timeline = routeTimeline(project)
  const frames = frameCount(project)
  const lastFrame = frames - 1
  const stops = activeStops(project)
  const percent = (frame: number) => 100 * frame / frames + '%'
  const span = (start: number, end: number) => ({ left: percent(start), width: percent(Math.max(1, end - start)) })

  const route = stops.slice(1).map((city, index) => ({
    index,
    title: stops[index].name + ' → ' + city.name,
    start: timeline?.legs[index].departure ?? (index === 0 ? Math.floor(frames * automaticTravelLeadIn) + 1
      : resolveTrigger(project, { kind: 'arrival', id: stops[index].id }) ?? 0),
    end: timeline?.legs[index].arrival ?? resolveTrigger(project, { kind: 'arrival', id: city.id }) ?? frames,
  }))
  const shots = (timeline?.shots ?? []).map(shot => ({
    id: shot.id,
    preset: shot.preset,
    title: cameraPresets[shot.preset],
    keys: shot.keys,
    ...shotRange(shot, timeline!.cues),
  }))

  const { clips: imageClips, rows: imageRows } = placeClips(project.images.flatMap(image => {
    const range = imageRange(project, image)
    return range ? [{ id: image.id, name: image.name, linked: image.start.kind !== 'time', ...range }] : []
  }))
  const { clips: motionClips, rows: motionRows } = placeClips(project.illustrations.flatMap(layer => {
    const range = illustrationRange(project, layer)
    return range ? [{ id: layer.id, name: layer.name, linked: layer.start.kind !== 'time', ...range }] : []
  }))
  const { clips: annotationClips, rows: annotationRows } = placeClips(project.annotations.flatMap(layer => {
    const range = annotationRange(project, layer)
    return range ? [{
      id: layer.id,
      name: layer.text,
      linked: layer.start.kind !== 'time',
      ...range,
      preview: range.start + (layer.fade ? annotationFadeLength(range.end - range.start) : 0),
    }] : []
  }))
  const { clips: newsClips, rows: newsRows } = placeClips([
    ...project.arrows.flatMap(layer => {
      const range = arrowRange(project, layer)
      return range ? [{ id: layer.id, kind: 'arrow' as const, name: layer.name, linked: layer.start.kind !== 'time', start: range.start, end: range.end, preview: range.drawEnd }] : []
    }),
    ...project.strikes.flatMap(layer => {
      const range = strikeRange(project, layer)
      return range ? [{ id: layer.id, kind: 'strike' as const, name: layer.name, linked: layer.start.kind !== 'time', start: range.start, end: range.end, preview: range.start }] : []
    }),
    ...project.overlays.flatMap(layer => {
      const range = overlayRange(project, layer)
      return range ? [{ id: layer.id, kind: 'overlay' as const, name: overlayLabel(layer), linked: layer.start.kind !== 'time', start: range.start, end: range.end, preview: range.start }] : []
    }),
    ...project.zones.flatMap(layer => {
      const range = zoneRange(project, layer)
      return range ? [{ id: layer.id, kind: 'zone' as const, name: layer.name, linked: layer.start.kind !== 'time', start: range.start, end: range.end, preview: range.start }] : []
    }),
    ...project.rangeRings.flatMap(layer => {
      const range = rangeRingRange(project, layer)
      return range ? [{ id: layer.id, kind: 'range' as const, name: layer.name, linked: layer.start.kind !== 'time', start: range.start, end: range.end, preview: range.start }] : []
    }),
    ...project.units.flatMap(layer => {
      const range = unitRange(project, layer)
      return range ? [{ id: layer.id, kind: 'unit' as const, name: layer.name, linked: layer.start.kind !== 'time', start: range.start, end: range.end, preview: range.start }] : []
    }),
  ])

  const graphics: GraphicItem[] = []
  for (const [id, style] of Object.entries(project.effects.countries)) {
    const city = stops.find(stop => stop.code === id)
    const at = resolveTrigger(project, style.trigger)
    if (at === undefined) continue
    graphics.push({
      key: 'country:' + id,
      at,
      label: city?.country ?? areaNames?.get(id) ?? id,
      selection: { kind: 'country', id },
      target: { kind: 'country', id },
      linked: style.trigger.kind !== 'time',
    })
  }
  for (const [id, style] of Object.entries(project.effects.pins)) {
    const city = stops.find(stop => stop.id === id)
    if (!city) continue
    const at = resolveTrigger(project, style.trigger)
    if (at === undefined) continue
    graphics.push({
      key: 'pin:' + id,
      at,
      label: city.name + ' pin',
      selection: { kind: 'stop', id },
      target: { kind: 'pin', id },
      linked: style.trigger.kind !== 'time',
    })
  }
  for (const [code, style] of Object.entries(project.land)) {
    const at = resolveTrigger(project, style.trigger)
    if (at === undefined) continue
    const name = style.outline?.name ?? stops.find(stop => stop.code === code)?.country ?? areaNames?.get(code) ?? code
    graphics.push({
      key: 'area:' + code,
      at,
      label: name + ' rise',
      selection: { kind: 'area', id: code },
      target: { kind: 'area', id: code },
      linked: style.trigger.kind !== 'time',
    })
  }

  const cues = new Map<number, NonNullable<typeof timeline>['cues']>()
  for (const cue of timeline?.cues ?? []) cues.set(cue.frame, [...(cues.get(cue.frame) ?? []), cue])

  useEffect(() => {
    if (!hasRaisedAreas && !Object.keys(project.effects.countries).length) return
    let current = true
    void getGeography().then(({ labels }) => {
      if (current) setAreaNames(new Map(labels.filter(label => label.kind !== 'cities')
        .map(label => [label.kind === 'countries' ? label.id.slice(8) : label.id, label.name])))
    }, () => { /* The markers still work with area codes. */ })
    return () => { current = false }
  }, [hasRaisedAreas, project.effects.countries])

  useEffect(() => {
    const viewport = scroll.current
    const track = plot.current
    if (!viewport || !track) return
    const x = position / frames * track.offsetWidth
    if (playing) {
      if (x < viewport.scrollLeft + viewport.clientWidth * 0.08 || x > viewport.scrollLeft + viewport.clientWidth * 0.85) {
        viewport.scrollLeft = Math.max(0, x - viewport.clientWidth * 0.25)
      }
    } else if (x < viewport.scrollLeft || x > viewport.scrollLeft + viewport.clientWidth - 2) {
      viewport.scrollLeft = Math.max(0, x - viewport.clientWidth * 0.35)
    }
  }, [position, frames, zoom, playing])

  useEffect(() => {
    const viewport = scroll.current
    if (!viewport) return
    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const rect = viewport!.getBoundingClientRect()
      const pointerOffset = event.clientX - rect.left
      const contentX = viewport!.scrollLeft + pointerOffset
      const trackWidth = plot.current?.offsetWidth || viewport!.clientWidth
      const ratio = clamp(contentX / Math.max(1, trackWidth), 0, 1)
      setZoom(prev => {
        const next = Math.round(clamp(prev * Math.exp(-event.deltaY * 0.006), 1, 16) * 100) / 100
        requestAnimationFrame(() => {
          const newTrackWidth = plot.current?.offsetWidth || viewport!.clientWidth
          viewport!.scrollLeft = Math.max(0, ratio * newTrackWidth - pointerOffset)
        })
        return next
      })
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    if (!cameraMenu) return
    function close(event: Event) {
      if (event instanceof KeyboardEvent && event.key === 'Escape') setCameraMenu(undefined)
      else if (event instanceof globalThis.PointerEvent && !(event.target as Element).closest('.camera-context-menu')) {
        setCameraMenu(undefined)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [cameraMenu])

  useEffect(() => {
    if (!narration) setProposedPauses(null)
  }, [narration])

  function snapTargets(options?: { ignoredCue?: string, ignoreKey?: string }) {
    const targets = new Set<number>([0, frames - 1, position])
    if (timeline) {
      for (const leg of timeline.legs) {
        targets.add(leg.departure)
        targets.add(leg.arrival)
      }
      for (const cue of timeline.cues) {
        if (cue.id !== options?.ignoredCue) targets.add(cue.frame)
      }
      for (const shot of timeline.shots) {
        const range = shotRange(shot, timeline.cues)
        targets.add(range.start)
        targets.add(range.end)
      }
    }
    for (const clip of imageClips) {
      if ('image:' + clip.id !== options?.ignoreKey) {
        targets.add(clip.start)
        targets.add(clip.end)
      }
    }
    for (const clip of motionClips) {
      if ('motion:' + clip.id !== options?.ignoreKey) {
        targets.add(clip.start)
        targets.add(clip.end)
      }
    }
    for (const clip of annotationClips) {
      if ('annotation:' + clip.id !== options?.ignoreKey) {
        targets.add(clip.start)
        targets.add(clip.end)
      }
    }
    for (const clip of newsClips) {
      if (clip.kind + ':' + clip.id !== options?.ignoreKey) {
        targets.add(clip.start)
        targets.add(clip.end)
      }
    }
    for (const item of graphics) {
      if (item.key !== options?.ignoreKey) targets.add(item.at)
    }
    return [...targets]
  }

  function snapFrame(frame: number, altKey: boolean, options?: { ignoredCue?: string, ignoreKey?: string }) {
    if (!snap || altKey || !plot.current) return { frame, snapped: undefined }
    const bounds = plot.current.getBoundingClientRect()
    const targets = snapTargets(options)
    const closest = targets.reduce((best, target) => Math.abs(target - frame) < Math.abs(best - frame) ? target : best)
    const hit = Math.abs(closest - frame) * bounds.width / frames <= 8
    return hit ? { frame: closest, snapped: closest } : { frame, snapped: undefined }
  }

  function atPointer(event: PointerEvent, ignoredCue?: string) {
    const bounds = plot.current!.getBoundingClientRect()
    const frame = clamp(Math.round((event.clientX - bounds.left) / bounds.width * frames), 0, frames - 1)
    return snapFrame(frame, event.altKey, { ignoredCue }).frame
  }

  function triggerLabel(trigger: Trigger) {
    if (trigger.kind === 'cue') {
      const cue = timeline?.cues.find(c => c.id === trigger.id)
      return `cue "${cue?.name ?? 'Cue'}"`
    }
    if (trigger.kind === 'arrival') {
      const city = stops.find(s => s.id === trigger.id)
      return `${city?.name ?? 'stop'} arrival`
    }
    return 'exact time'
  }

  function beginClipDrag(
    event: PointerEvent,
    spec: Omit<ClipDragState, 'startX' | 'moved' | 'start' | 'end' | 'snapFrame'>,
  ) {
    if (!ready || event.button !== 0) return
    event.stopPropagation()
    suppressClick.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setLinkPrompt(undefined)
    setClipDrag({
      ...spec,
      startX: event.clientX,
      moved: false,
      start: spec.origStart,
      end: spec.origEnd,
    })
  }

  function moveClipDrag(event: PointerEvent) {
    if (!clipDrag || !plot.current) return
    const dx = event.clientX - clipDrag.startX
    if (!clipDrag.moved && Math.abs(dx) < 4) return
    const width = Math.max(1, plot.current.getBoundingClientRect().width)
    const delta = Math.round(dx / width * frames)
    const spanLen = Math.max(clipDrag.minDuration, clipDrag.origEnd - clipDrag.origStart)
    let start = clipDrag.origStart
    let end = clipDrag.origEnd
    let snapped: number | undefined

    if (clipDrag.mode === 'move') {
      const rawStart = clamp(clipDrag.origStart + delta, clipDrag.minStart, clipDrag.maxEnd - spanLen)
      const sEdge = snapFrame(rawStart, event.altKey, { ignoreKey: clipDrag.key })
      const eEdge = snapFrame(rawStart + spanLen, event.altKey, { ignoreKey: clipDrag.key })
      if (sEdge.snapped !== undefined && Math.abs(sEdge.frame - rawStart) <= Math.abs(eEdge.frame - (rawStart + spanLen))) {
        start = clamp(sEdge.frame, clipDrag.minStart, clipDrag.maxEnd - spanLen)
        end = start + spanLen
        snapped = start
      } else if (eEdge.snapped !== undefined) {
        end = clamp(eEdge.frame, clipDrag.minStart + spanLen, clipDrag.maxEnd)
        start = end - spanLen
        snapped = end
      } else {
        start = rawStart
        end = rawStart + spanLen
      }
      onSeek(start)
    } else if (clipDrag.mode === 'trim-left') {
      const rawStart = clamp(clipDrag.origStart + delta, clipDrag.minStart, clipDrag.origEnd - clipDrag.minDuration)
      const sEdge = snapFrame(rawStart, event.altKey, { ignoreKey: clipDrag.key })
      start = clamp(sEdge.frame, clipDrag.minStart, clipDrag.origEnd - clipDrag.minDuration)
      end = clipDrag.origEnd
      snapped = sEdge.snapped !== undefined ? start : undefined
      onSeek(start)
    } else {
      const rawEnd = clamp(clipDrag.origEnd + delta, clipDrag.origStart + clipDrag.minDuration, clipDrag.maxEnd)
      const eEdge = snapFrame(rawEnd, event.altKey, { ignoreKey: clipDrag.key })
      start = clipDrag.origStart
      end = clamp(eEdge.frame, clipDrag.origStart + clipDrag.minDuration, clipDrag.maxEnd)
      snapped = eEdge.snapped !== undefined ? end : undefined
      onSeek(Math.min(lastFrame, end))
    }

    setClipDrag({ ...clipDrag, moved: true, start, end, snapFrame: snapped })
  }

  function endClipDrag(event: PointerEvent) {
    if (!clipDrag) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const finished = clipDrag
    setClipDrag(undefined)
    if (!finished.moved) return
    suppressClick.current = true
    const edit: ClipEdit = {
      target: finished.target,
      start: finished.start,
      end: finished.end,
      mode: finished.mode,
    }
    const trigger = getClipTrigger(project, finished.target)
    if ((finished.mode === 'move' || finished.mode === 'trim-left') && finished.start !== finished.origStart && trigger && trigger.kind !== 'time') {
      setLinkPrompt({ edit, trigger, label: triggerLabel(trigger) })
      return
    }
    onEditClip(edit)
  }

  function effectiveSpan(key: string, start: number, end: number) {
    if (clipDrag?.key === key && clipDrag.moved) return { start: clipDrag.start, end: clipDrag.end }
    return { start, end }
  }

  function runPauseDetection() {
    if (!narration || project.preset === 'reveal') return
    const existingCueFrames = (timeline?.cues ?? []).map(c => c.frame)
    const remainingSlots = Math.max(0, maxCues - (timeline?.cues.length ?? 0))
    const found = detectVoiceoverPauses(narration.peaks, peaksPerSecond, {
      offsetFrames: voiceoverStart,
      totalFrames: frames,
      existingCueFrames,
      maxNew: remainingSlots,
    })
    setProposedPauses(found.map(frame => ({ frame, accepted: true })))
  }

  const showVoice = Boolean(narration) || selection?.kind === 'voiceover'
  const showGraphics = graphics.length > 0 || selection?.kind === 'country' || selection?.kind === 'area' || selection?.kind === 'pin'
  const showImages = imageClips.length > 0 || selection?.kind === 'image'
  const showMotion = motionClips.length > 0 || selection?.kind === 'motion'
  const showText = annotationClips.length > 0 || selection?.kind === 'annotation'
  const showNews = newsClips.length > 0
    || selection?.kind === 'arrow' || selection?.kind === 'strike' || selection?.kind === 'overlay'
    || selection?.kind === 'zone' || selection?.kind === 'range' || selection?.kind === 'unit'
  const canCue = project.preset !== 'reveal' && (!timeline || timeline.cues.length < maxCues)
  const acceptedPauses = proposedPauses?.filter(p => p.accepted).map(p => p.frame) ?? []
  const promptCueId = linkPrompt?.trigger.kind === 'cue' ? linkPrompt.trigger.id : undefined

  const collapsedTracks = [
    !showVoice && { id: 'voiceover', label: 'Voiceover', onAdd: onImportVoiceover },
    !showGraphics && { id: 'effects', label: 'Effects', onAdd: onAddEffect },
    !showNews && { id: 'news', label: 'News', onAdd: onAddNews },
    !showImages && { id: 'images', label: 'Image', onAdd: onAddImage },
    !showMotion && { id: 'motion', label: 'Motion', onAdd: onAddMotion },
    !showText && { id: 'text', label: 'Text', onAdd: onAddText },
  ].filter((item): item is { id: string, label: string, onAdd: () => void } => Boolean(item))

  const activeSnapGuide = clipDrag?.snapFrame ?? keyDrag?.snapFrame

  return <section className="timeline-overview" aria-label="Timeline">
    <div className="overview-toolbar">
      <div className="timeline-transport" role="group" aria-label="Playback controls">
        <button type="button" className="reset" aria-label={strings.transport.restart} title={strings.transport.restart}
          disabled={!ready} onClick={() => onSeek(0)}><RotateCcw size={14} /></button>
        <button type="button" className="reset" aria-label={strings.transport.previousFrame} title={strings.transport.previousFrame + ' (←)'}
          disabled={!ready || position === 0} onClick={() => onSeek(position - 1)}><StepBack size={14} /></button>
        <button type="button" className="play" aria-label={playing ? strings.transport.pause : strings.transport.play}
          title={(playing ? strings.transport.pause : strings.transport.play) + ' (Space)'}
          disabled={!ready} onClick={onTogglePlay}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>
        <button type="button" className="reset" aria-label={strings.transport.nextFrame} title={strings.transport.nextFrame + ' (→)'}
          disabled={!ready || position === lastFrame} onClick={() => onSeek(position + 1)}><StepForward size={14} /></button>
      </div>
      <output className="overview-time" aria-label={strings.transport.scrubber}>
        {timecode(position)} <span>/ {timecode(frames)}</span>
      </output>
      <div className="overview-actions">
        {project.preset !== 'reveal' && <>
          <label className="overview-snap" title="Snap clips and keyframes (hold Alt while dragging to disable)">
            <input type="checkbox" checked={snap} onChange={event => setSnap(event.target.checked)} />
            <span>Snap</span>
          </label>
          <button type="button" className="secondary-button add-timeline-cue" aria-keyshortcuts="M" title="Add cue at playhead (M)"
            disabled={!ready || !canCue} onClick={onAddCue}><Plus size={13} /> Cue</button>
          {narration && (
            <button type="button" className="secondary-button add-timeline-cue" title="Detect voiceover pauses and propose cues"
              disabled={!ready || !canCue} onClick={runPauseDetection}><Sparkles size={13} /> Detect pauses</button>
          )}
        </>}
        <label className="overview-zoom" title="Ctrl/⌘ + scroll wheel to zoom"><span>Zoom</span>
          <select aria-label="Timeline zoom" value={zoom} onChange={event => setZoom(Number(event.target.value))}>
            <option value={1}>Fit</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
            <option value={8}>8×</option>
            <option value={16}>16×</option>
            {![1, 2, 4, 8, 16].includes(zoom) && <option value={zoom}>{zoom.toFixed(1)}×</option>}
          </select>
        </label>
      </div>
    </div>

    {linkPrompt && (
      <div className="timeline-inline-prompt" role="region" aria-label="Linked trigger action">
        <span>Linked to {linkPrompt.label}.</span>
        <div className="inline-prompt-actions">
          {promptCueId && (
            <button type="button" className="secondary-button" onClick={() => {
              onEditClip(linkPrompt.edit, { moveCueId: promptCueId })
              setLinkPrompt(undefined)
            }}>Move cue to {timecode(linkPrompt.edit.start)}</button>
          )}
          <button type="button" className="secondary-button" onClick={() => {
            onEditClip(linkPrompt.edit, { unlinkTrigger: true })
            setLinkPrompt(undefined)
          }}><Unlink2 size={12} /> Unlink &amp; set exact time</button>
          <button type="button" className="icon-button" aria-label="Cancel" onClick={() => setLinkPrompt(undefined)}>
            <X size={13} />
          </button>
        </div>
      </div>
    )}

    {proposedPauses !== null && (
      <div className="timeline-inline-prompt" role="region" aria-label="Detected voiceover pauses">
        <span>
          {proposedPauses.length
            ? `Detected ${proposedPauses.length} pause${proposedPauses.length === 1 ? '' : 's'} — click pins on Voiceover track to toggle`
            : 'No pauses detected between speech phrases.'}
        </span>
        <div className="inline-prompt-actions">
          {acceptedPauses.length > 0 && (
            <button type="button" className="secondary-button" onClick={() => {
              onAcceptPauseCues(acceptedPauses)
              setProposedPauses(null)
            }}><Check size={12} /> Add {acceptedPauses.length} cue{acceptedPauses.length === 1 ? '' : 's'}</button>
          )}
          <button type="button" className="secondary-button" onClick={() => setProposedPauses(null)}>Dismiss</button>
        </div>
      </div>
    )}

    <div className="timeline-tracks">
      <div className="track-names">
        <div className="track-ruler-label">Timecode</div>
        <button type="button" aria-pressed={selection?.kind === 'route' || selection?.kind === 'leg'}
          onClick={() => onSelect({ kind: 'route', id: 'route' })} aria-label="Open route timing">
          <Route size={14} /><span>Route</span>
        </button>
        <button type="button" aria-pressed={selection?.kind === 'shot'}
          onClick={() => onSelect({ kind: 'shot', id: shots[0]?.id ?? 'new' })} aria-label="Open camera moves">
          <Video size={14} /><span>Camera</span>
        </button>
        {showVoice && <button type="button" aria-pressed={selection?.kind === 'voiceover'}
          onClick={() => onSelect({ kind: 'voiceover', id: 'voiceover' })} aria-label="Open voiceover">
          <AudioLines size={14} /><span>Voiceover</span>
        </button>}
        {showGraphics && <button type="button"
          aria-pressed={selection?.kind === 'country' || selection?.kind === 'area' || selection?.kind === 'pin'}
          onClick={onAddEffect} aria-label="Open effects">
          <Palette size={14} /><span>Effects</span>
        </button>}
        {showImages && <button type="button" aria-pressed={selection?.kind === 'image'}
          onClick={() => onSelect({ kind: 'image', id: project.images[0]?.id ?? 'new' })} aria-label="Open images">
          <Image size={14} /><span>Images</span>
        </button>}
        {showMotion && <button type="button" aria-pressed={selection?.kind === 'motion'}
          onClick={() => onSelect({ kind: 'motion', id: project.illustrations[0]?.id ?? 'new' })} aria-label="Open motion">
          <Navigation size={14} /><span>Motion</span>
        </button>}
        {showText && <button type="button" aria-pressed={selection?.kind === 'annotation'}
          onClick={() => onSelect({ kind: 'annotation', id: project.annotations[0]?.id ?? 'new' })} aria-label="Open text">
          <Type size={14} /><span>Text</span>
        </button>}
        {showNews && <button type="button"
          aria-pressed={selection?.kind === 'arrow' || selection?.kind === 'strike' || selection?.kind === 'overlay'
            || selection?.kind === 'zone' || selection?.kind === 'range' || selection?.kind === 'unit'}
          onClick={onAddNews} aria-label="Open news layers">
          <Crosshair size={14} /><span>News</span>
        </button>}
      </div>

      <div className="track-scroll" ref={scroll}>
        <div className="track-plot" ref={plot} style={{ width: zoom * 100 + '%' }}
          onPointerDown={event => {
            if (!ready || event.button !== 0 || (event.target as Element).closest('button, .clip-handle-left, .clip-handle-right')) return
            event.currentTarget.setPointerCapture(event.pointerId)
            onSeek(atPointer(event))
          }}
          onPointerMove={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId) && event.target === event.currentTarget) {
              onSeek(atPointer(event))
            }
          }}>
          <div className="track-ruler">
            {timelineTicks(frames, zoom).map(at => <span key={at} style={{ left: percent(at) }}>{timecode(at)}</span>)}
            {[...cues].map(([at, group]) => {
              const names = group.map(cue => cue.name).join(', ')
              const cue = group.length === 1 ? group[0] : undefined
              const draggable = cue && !cue.locked
              const selected = cue && selection?.kind === 'cue' && selection.id === cue.id
              return <button key={at} type="button" className="track-cue" data-selected={selected || undefined}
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
                  onSelect(cue ? { kind: 'cue', id: cue.id } : { kind: 'route', id: 'route' }, at)
                }}>
                {group.every(item => item.locked) ? <Lock size={11} /> : <Flag size={11} />}
              </button>
            })}
          </div>

          <div className="track-lane">
            {route.length ? route.map(({ index, title, start, end }) => {
              const legKey = 'leg:' + index
              const minStart = index > 0 ? route[index - 1].end : 0
              const maxEnd = index < route.length - 1 ? route[index + 1].start : lastFrame
              const shown = effectiveSpan(legKey, start, end)
              return (
                <button type="button" key={title} disabled={!ready}
                  className="track-clip route-clip"
                  data-selected={(selection?.kind === 'leg' && selection.id === String(index)) || undefined}
                  style={span(shown.start, shown.end)} title={`${title} · ${timecode(shown.start)}–${timecode(shown.end)}`}
                  onPointerDown={event => beginClipDrag(event, {
                    key: legKey, target: { kind: 'leg', index }, mode: 'move',
                    origStart: start, origEnd: end, minStart, maxEnd, minDuration: 1,
                  })}
                  onPointerMove={moveClipDrag}
                  onPointerUp={endClipDrag}
                  onPointerCancel={endClipDrag}
                  onClick={event => {
                    if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                    onSelect({ kind: 'leg', id: String(index) }, start)
                  }}>
                  <span className="clip-handle-left" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, {
                      key: legKey, target: { kind: 'leg', index }, mode: 'trim-left',
                      origStart: start, origEnd: end, minStart, maxEnd, minDuration: 1,
                    })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                  <span className="clip-label">{title}</span>
                  <span className="clip-handle-right" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, {
                      key: legKey, target: { kind: 'leg', index }, mode: 'trim-right',
                      origStart: start, origEnd: end, minStart, maxEnd, minDuration: 1,
                    })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                </button>
              )
            }) : <div className="track-clip route-clip reveal-clip">{stops[0].country} reveal</div>}
          </div>

          <div className="track-lane"
            onDoubleClick={(event: MouseEvent<HTMLDivElement>) => {
              if (!ready || project.preset === 'reveal' || !plot.current) return
              if ((event.target as Element).closest('button')) return
              const bounds = plot.current.getBoundingClientRect()
              const frame = clamp(Math.round((event.clientX - bounds.left) / bounds.width * frames), 0, lastFrame)
              onAddCameraShotAt(frame)
            }}>
            {shots.length ? <>
              {shots.map(({ id, title, start, end }) => (
                <button type="button" key={id} disabled={!ready}
                  className="track-clip camera-clip"
                  data-selected={(selection?.kind === 'shot' && selection.id === id) || undefined}
                  style={span(start, end)} title={title + ' (Right-click for preset)'}
                  onContextMenu={event => {
                    event.preventDefault()
                    setCameraMenu({ shotId: id, x: event.clientX, y: event.clientY })
                  }}
                  onClick={() => onSelect({ kind: 'shot', id }, start)}>{title}</button>
              ))}
              {shots.flatMap(shot => shot.keys.map((key, keyIndex) => {
                const kf = keyDrag?.shotId === shot.id && keyDrag.keyIndex === keyIndex && keyDrag.moved
                  ? keyDrag.frame
                  : keyFrame(key, timeline?.cues ?? [])
                const prevBound = keyIndex > 0 ? keyFrame(shot.keys[keyIndex - 1], timeline?.cues ?? []) + 1 : 0
                const nextBound = keyIndex < shot.keys.length - 1 ? keyFrame(shot.keys[keyIndex + 1], timeline?.cues ?? []) - 1 : lastFrame
                return (
                  <button key={shot.id + ':k' + keyIndex} type="button" disabled={!ready}
                    className="camera-key-diamond"
                    data-linked={Boolean(key.cue) || undefined}
                    style={{ left: percent(kf) }}
                    title={`Camera keyframe ${keyIndex + 1} · ${timecode(kf)}`}
                    aria-label={`Camera keyframe ${keyIndex + 1} at ${timecode(kf)}`}
                    onContextMenu={event => {
                      event.preventDefault()
                      setCameraMenu({ shotId: shot.id, x: event.clientX, y: event.clientY })
                    }}
                    onPointerDown={event => {
                      if (!ready || event.button !== 0) return
                      event.stopPropagation()
                      suppressClick.current = false
                      event.currentTarget.setPointerCapture(event.pointerId)
                      setKeyDrag({ shotId: shot.id, keyIndex, startX: event.clientX, moved: false, frame: kf })
                    }}
                    onPointerMove={event => {
                      if (!keyDrag || keyDrag.shotId !== shot.id || keyDrag.keyIndex !== keyIndex || !plot.current) return
                      const dx = event.clientX - keyDrag.startX
                      if (!keyDrag.moved && Math.abs(dx) < 4) return
                      const bounds = plot.current.getBoundingClientRect()
                      const raw = clamp(Math.round((event.clientX - bounds.left) / bounds.width * frames), prevBound, nextBound)
                      const snapped = snapFrame(raw, event.altKey)
                      const nextFrame = clamp(snapped.frame, prevBound, nextBound)
                      setKeyDrag({ ...keyDrag, moved: true, frame: nextFrame, snapFrame: snapped.snapped })
                      onSeek(nextFrame)
                    }}
                    onPointerUp={event => {
                      if (!keyDrag || keyDrag.shotId !== shot.id || keyDrag.keyIndex !== keyIndex) return
                      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
                      const finished = keyDrag
                      setKeyDrag(undefined)
                      if (finished.moved) {
                        suppressClick.current = true
                        onRetimeCameraKey(shot.id, keyIndex, finished.frame)
                      }
                    }}
                    onPointerCancel={() => setKeyDrag(undefined)}
                    onClick={event => {
                      if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                      onSelect({ kind: 'shot', id: shot.id }, kf)
                    }} />
                )
              }))}
            </> : <button type="button" className="track-empty" onClick={() => onSelect({ kind: 'shot', id: 'new' })}>
              Auto camera · + Add camera move (or double-click track)
            </button>}
          </div>

          {showVoice && <div className="track-lane voice-track">
            {narration ? <Waveform narration={narration} start={voiceoverStart} frames={frames} />
              : <button type="button" className="track-empty" disabled={busy} onClick={onImportVoiceover}>Import voiceover</button>}
            {proposedPauses?.map(item => (
              <button key={item.frame} type="button" className="pause-proposal-pin"
                data-accepted={item.accepted || undefined}
                style={{ left: percent(item.frame) }}
                title={`Detected pause at ${timecode(item.frame)} (click to ${item.accepted ? 'skip' : 'include'})`}
                onClick={event => {
                  event.stopPropagation()
                  onSeek(item.frame)
                  setProposedPauses(prev => prev ? prev.map(p => p.frame === item.frame ? { ...p, accepted: !p.accepted } : p) : prev)
                }}>
                <Flag size={10} />
              </button>
            ))}
          </div>}

          {showGraphics && <div className="track-lane graphics-track">
            {graphics.map(item => {
              const shown = effectiveSpan(item.key, item.at, item.at + 1)
              return (
                <button key={item.key} type="button" disabled={!ready}
                  className="effect-chip"
                  data-selected={(selection?.kind === item.selection.kind && selection.id === item.selection.id) || undefined}
                  style={{ left: percent(shown.start) }}
                  title={item.label + ' · ' + timecode(shown.start)}
                  aria-label={item.label + ' at ' + timecode(shown.start)}
                  onPointerDown={event => beginClipDrag(event, {
                    key: item.key, target: item.target, mode: 'move',
                    origStart: item.at, origEnd: item.at + 1, minStart: 0, maxEnd: frames, minDuration: 1,
                  })}
                  onPointerMove={moveClipDrag}
                  onPointerUp={endClipDrag}
                  onPointerCancel={endClipDrag}
                  onClick={event => {
                    if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                    onSelect(item.selection, item.at)
                  }}>
                  <i />
                  {item.linked && <Link2 size={10} className="clip-link-icon" aria-label="Linked to trigger" />}
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>}

          {showImages && <div className="track-lane image-track">
            {imageClips.map(({ id, name, linked, start, end, row }) => {
              const shown = effectiveSpan('image:' + id, start, end)
              const spec = {
                key: 'image:' + id, target: { kind: 'image' as const, id },
                origStart: start, origEnd: end, minStart: 0, maxEnd: frames, minDuration: 1,
              }
              return (
                <button type="button" className="track-clip image-clip" disabled={!ready} key={id}
                  data-selected={(selection?.kind === 'image' && selection.id === id) || undefined}
                  style={{ ...span(shown.start, shown.end), top: (row / Math.max(1, imageRows)) * 100 + '%', height: 100 / Math.max(1, imageRows) + '%' }}
                  title={name + ' · ' + timecode(shown.start) + ' to ' + timecode(shown.end)}
                  onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'move' })}
                  onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag}
                  onClick={event => {
                    if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                    onSelect({ kind: 'image', id }, start + Math.min(imageTransitionFrames, Math.floor((end - start - 1) / 2)))
                  }}>
                  <span className="clip-handle-left" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-left' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                  {linked && <Link2 size={10} className="clip-link-icon" aria-label="Linked" />}
                  <span className="clip-label">{name}</span>
                  <span className="clip-handle-right" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-right' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                </button>
              )
            })}
          </div>}

          {showMotion && <div className="track-lane">
            {motionClips.map(({ id, name, linked, start, end, row }) => {
              const shown = effectiveSpan('motion:' + id, start, end)
              const spec = {
                key: 'motion:' + id, target: { kind: 'motion' as const, id },
                origStart: start, origEnd: end, minStart: 0, maxEnd: frames, minDuration: 2,
              }
              return (
                <button type="button" className="track-clip motion-clip" disabled={!ready} key={id}
                  data-selected={(selection?.kind === 'motion' && selection.id === id) || undefined}
                  style={{ ...span(shown.start, shown.end), top: (row / Math.max(1, motionRows)) * 100 + '%', height: 100 / Math.max(1, motionRows) + '%' }}
                  title={name + ' · ' + timecode(shown.start) + ' to ' + timecode(shown.end)}
                  onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'move' })}
                  onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag}
                  onClick={event => {
                    if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                    onSelect({ kind: 'motion', id }, start)
                  }}>
                  <span className="clip-handle-left" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-left' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                  {linked && <Link2 size={10} className="clip-link-icon" aria-label="Linked" />}
                  <span className="clip-label">{name}</span>
                  <span className="clip-handle-right" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-right' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                </button>
              )
            })}
          </div>}

          {showText && <div className="track-lane">
            {annotationClips.map(({ id, name, linked, start, end, row, preview }) => {
              const shown = effectiveSpan('annotation:' + id, start, end)
              const spec = {
                key: 'annotation:' + id, target: { kind: 'annotation' as const, id },
                origStart: start, origEnd: end, minStart: 0, maxEnd: frames, minDuration: 1,
              }
              return (
                <button type="button" className="track-clip annotation-clip" disabled={!ready} key={id}
                  data-selected={(selection?.kind === 'annotation' && selection.id === id) || undefined}
                  style={{ ...span(shown.start, shown.end), top: (row / Math.max(1, annotationRows)) * 100 + '%', height: 100 / Math.max(1, annotationRows) + '%' }}
                  title={name + ' · ' + timecode(shown.start) + ' to ' + timecode(shown.end)}
                  onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'move' })}
                  onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag}
                  onClick={event => {
                    if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                    onSelect({ kind: 'annotation', id }, preview)
                  }}>
                  <span className="clip-handle-left" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-left' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                  {linked && <Link2 size={10} className="clip-link-icon" aria-label="Linked" />}
                  <span className="clip-label">{name}</span>
                  <span className="clip-handle-right" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-right' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                </button>
              )
            })}
          </div>}

          {showNews && <div className="track-lane">
            {newsClips.map(({ id, kind, name, linked, start, end, row, preview }) => {
              const clipKey = kind + ':' + id
              const shown = effectiveSpan(clipKey, start, end)
              const minDuration = kind === 'strike' ? 6 : 1
              const spec = {
                key: clipKey, target: { kind, id },
                origStart: start, origEnd: end, minStart: 0, maxEnd: frames, minDuration,
              }
              return (
                <button type="button" className={`track-clip news-clip news-${kind}`} disabled={!ready} key={clipKey}
                  data-selected={(selection?.kind === kind && selection.id === id) || undefined}
                  style={{ ...span(shown.start, shown.end), top: (row / Math.max(1, newsRows)) * 100 + '%', height: 100 / Math.max(1, newsRows) + '%' }}
                  title={name + ' · ' + timecode(shown.start) + ' to ' + timecode(shown.end)}
                  onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'move' })}
                  onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag}
                  onClick={event => {
                    if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return }
                    onSelect({ kind, id }, preview)
                  }}>
                  <span className="clip-handle-left" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-left' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                  {linked && <Link2 size={10} className="clip-link-icon" aria-label="Linked" />}
                  <span className="clip-label">{name}</span>
                  <span className="clip-handle-right" aria-hidden="true"
                    onPointerDown={event => beginClipDrag(event, { ...spec, mode: 'trim-right' })}
                    onPointerMove={moveClipDrag} onPointerUp={endClipDrag} onPointerCancel={endClipDrag} />
                </button>
              )
            })}
          </div>}

          {activeSnapGuide !== undefined && (
            <div className="timeline-snap-guide" style={{ left: percent(activeSnapGuide) }} aria-hidden="true" />
          )}
          <div className="overview-playhead" style={{ left: percent(position) }} aria-hidden="true" />
        </div>
      </div>
    </div>

    {collapsedTracks.length > 0 && (
      <div className="timeline-add-tracks" role="group" aria-label="Add optional tracks">
        <span>Add track</span>
        {collapsedTracks.map(track => (
          <button key={track.id} type="button" className="track-add-pill" disabled={busy} onClick={track.onAdd}>
            <Plus size={12} /> {track.label}
          </button>
        ))}
      </div>
    )}

    {cameraMenu && (
      <div className="camera-context-menu" role="menu" aria-label="Camera move preset"
        style={{ left: Math.min(window.innerWidth - 190, cameraMenu.x), top: Math.max(8, cameraMenu.y - 210) }}>
        {(Object.entries(cameraPresets) as [CameraPreset, string][]).map(([preset, label]) => (
          <button key={preset} type="button" role="menuitem" onClick={() => {
            onChangeCameraPreset(cameraMenu.shotId, preset)
            setCameraMenu(undefined)
          }}>{label}</button>
        ))}
        <hr />
        <button type="button" role="menuitem" className="danger-item" onClick={() => {
          onDeleteCameraShot(cameraMenu.shotId)
          setCameraMenu(undefined)
        }}><Trash2 size={13} /> Delete camera move</button>
      </div>
    )}
  </section>
}
