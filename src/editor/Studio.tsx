import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, AudioLines, FolderOpen, Globe2, Image, Maximize2, Navigation, Minimize2, Package, PanelTop, Pause, Play, RotateCcw, Route, Save, StepBack, StepForward, Type, Video } from 'lucide-react'
import {
  activeStops, createCustomStop, downloadFile, fileStem, formats, labelsForStops, loadProject, mapViews, maxStops, parseProject, presets,
  projectName, saveProject, type City, type Format, type Project,
} from '../project'
import { fps, frameCount, maxCues, maxTimelineFrames, resizeTimeline, routeLegCount, routeTimeline, timecode, type Timeline } from '../timeline'
import { detachRemovedCues, validCameraTrack } from '../cameraTrack'
import { imageTransitionFrames, maxImages, maxProjectBytes, routeStylesForStops } from '../layers'
import { artworkSources, maxTotalImageData } from '../artwork'
import { legWaypoints } from '../routePaths'
import { defaultPinStyle, resolveTrigger } from '../effects'
import { createImageLayer, prepareOverlay } from '../map/images'
import type { Coordinate } from '../map/geography'
import type { Flight } from '../map/flight'
import { maxAnnotations } from '../annotations'
import { Annotations } from './Annotations'
import { maxIllustrations } from '../illustrations'
import { Illustrations } from './Illustrations'
import { maxRaisedAreas, type LandStyle } from '../land'
import { RegionSketch, type SketchRequest } from './RegionSketch'
import { CameraPresetEditor, type CameraPreview } from './CameraPresets'
import { CityPicker } from './CityPicker'
import { ImageLayers } from './ImageLayers'
import { useImageAssets } from './useImageAssets'
import { MapStylePicker } from './MapStylePicker'
import { Controls, ProjectPanel, type InspectorTab } from './Controls'
import { NarrationPanel, scheduleNarration, useNarration } from './Narration'
import { TimelineEditor } from './Timeline'
import { TimelineOverview, type TimelinePanel } from './TimelineOverview'
import { useWorkspaceLayout, WorkspaceDivider } from './WorkspaceLayout'

const timelinePanels = {
  route: { label: 'Route timing', icon: Route }, camera: { label: 'Camera keyframes', icon: Video },
  voiceover: { label: 'Voiceover', icon: AudioLines }, images: { label: 'Images', icon: Image },
  motion: { label: 'Motion', icon: Navigation }, annotation: { label: 'Text', icon: Type },
} as const

type RouteEdit = { timeline: Project['timeline'], stops?: City[], routePaths?: Project['routePaths'] }

type ArtworkTarget = { kind: 'image' } | { kind: 'illustration' | 'pin', id: string }

export function Studio() {
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const openFile = useRef<HTMLInputElement>(null)
  const voiceoverFile = useRef<HTMLInputElement>(null)
  const map = useRef<Flight | null>(null)
  const projectRef = useRef<Project>(null)
  const time = useRef(0)
  const [project, setProject] = useState(loadProject)
  const [history, setHistory] = useState<{ past: RouteEdit[], future: RouteEdit[] }>({ past: [], future: [] })
  const [cameraPreview, setCameraPreview] = useState<CameraPreview>()
  const [timingError, setTimingError] = useState('')
  const [position, setPosition] = useState(0)
  const [scale, setScale] = useState(0)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [sketch, setSketch] = useState<SketchRequest>()
  const [exportKind, setExportKind] = useState<'mp4' | 'pack'>()
  const busy = exportKind !== undefined
  const [progress, setProgress] = useState(0)
  const [mapError, setMapError] = useState('')
  const [message, setMessage] = useState('')
  const layout = useWorkspaceLayout(Boolean(message))
  const [localSaved, setLocalSaved] = useState(true)
  const [download, setDownload] = useState<{ url: string, name: string }>()
  const [pickerIndex, setPickerIndex] = useState<number>()
  const [inspector, setInspector] = useState<InspectorTab>('map')
  const [panel, setPanel] = useState<TimelinePanel>('route')
  const [activeAnnotation, setActiveAnnotation] = useState<string>()
  const [activeMotion, setActiveMotion] = useState<string>()
  const [activeImage, setActiveImage] = useState<string>()
  const [imageLoading, setImageLoading] = useState(false)
  const [imageError, setImageError] = useState('')
  const [imageTarget, setImageTarget] = useState<ArtworkTarget>()
  const imageRequest = useRef(0)
  const { images, illustrations, effects } = project
  const artwork = useMemo(() => artworkSources({ images, illustrations, effects }), [images, illustrations, effects])
  const imageAssets = useImageAssets(artwork)
  const imageAssetRef = useRef(imageAssets.assets)
  const voiceover = useNarration()
  const { audio, narration } = voiceover
  const { width, height } = formats[project.format]
  const frames = frameCount(project)
  const lastFrame = frames - 1
  const voiceoverStart = Math.min(project.narrationStart, lastFrame)
  const previewProject = useMemo(() => cameraPreview && project.timeline
    ? { ...project, timeline: { ...project.timeline, shots: cameraPreview.shots } }
    : project, [project, cameraPreview])
  const playbackEnd = cameraPreview ? cameraPreview.end + 1 : frames
  const routeKey = JSON.stringify([project.preset, activeStops(project)])
  const pathGeometry = JSON.stringify(project.routePaths)
  const focusLeg = sketch?.kind === 'route' ? sketch.index : undefined
  const overviewWaypoints = sketch?.kind === 'route' ? sketch.overviewWaypoints : undefined
  const countryGeometry = project.view === 'globe'
    ? JSON.stringify(Object.entries(project.effects.countries).map(([code, style]) => [code, style.width]).sort())
    : ''

  const landGeometry = project.view === 'globe'
    ? JSON.stringify(Object.keys(project.land).sort().map(id => [id, project.land[id].outline?.ring]))
    : ''

  useEffect(() => { imageAssetRef.current = imageAssets.assets }, [imageAssets.assets])

  useEffect(() => {
    projectRef.current = project
    setLocalSaved(saveProject(project))
  }, [project])

  useEffect(() => {
    let disposed = false
    let current: Flight | undefined
    setMapError('')
    setReady(false)
    setPlaying(false)
    const renderer = project.view === 'flat'
      ? import('../map/flat').then(module => module.createFlat)
      : import('../map/flight').then(module => module.createFlight)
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

  useEffect(() => {
    const element = frame.current!
    const observer = new ResizeObserver(() => setScale(Math.min(element.clientWidth / width, element.clientHeight / height)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [width, height])

  useEffect(() => {
    const current = map.current
    if (!ready || busy || !playing || !current) return
    let request: number
    const from = time.current
    const start = performance.now()
    const device = narration ? audio.current : null
    const scheduled = device && narration
      ? scheduleNarration(device.context, device.gain, narration.buffer, from / fps, voiceoverStart / fps, playbackEnd / fps)
      : null

    function tick(now: number) {
      const elapsed = device && scheduled ? device.context.currentTime - scheduled.origin : (now - start) / 1000
      const next = Math.min(playbackEnd - 1, from + Math.max(0, Math.floor(elapsed * fps)))
      if (elapsed >= (playbackEnd - from) / fps) {
        if (time.current !== next) {
          time.current = next
          setPosition(next)
        }
        setPlaying(false)
        return
      }
      if (next === time.current) {
        request = requestAnimationFrame(tick)
        return
      }
      time.current = next
      setPosition(next)
      try {
        current!.draw(next, previewProject, imageAssets.assets)
      } catch {
        setMapError('The map could not render this route.')
        setReady(false)
        setPlaying(false)
        return
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(request)
      scheduled?.stop()
    }
  }, [previewProject, ready, busy, playing, audio, narration, voiceoverStart, playbackEnd, imageAssets.assets])

  useEffect(() => {
    const current = map.current
    if (!ready || busy || playing || !current) return
    const deadline = performance.now() + 15000
    let request: number
    function renderStill() {
      try {
        current!.draw(position, previewProject, imageAssets.assets, focusLeg, overviewWaypoints)
        if (!current!.isSettled() && performance.now() < deadline) request = requestAnimationFrame(renderStill)
      } catch {
        setMapError('The map could not render this view.')
        setReady(false)
      }
    }
    renderStill()
    return () => cancelAnimationFrame(request)
  }, [previewProject, ready, busy, playing, position, imageAssets.assets, focusLeg, overviewWaypoints])

  useEffect(() => () => {
    if (download) URL.revokeObjectURL(download.url)
  }, [download])

  function seek(next: number) {
    setPlaying(false)
    const frame = Math.max(0, Math.min(next, lastFrame))
    time.current = frame
    setPosition(frame)
  }

  function togglePlayback() {
    if (playing) {
      setPlaying(false)
      return
    }
    const first = cameraPreview?.start ?? 0
    if (time.current >= playbackEnd - 1 || time.current < first) seek(first)
    playFromCurrentFrame()
  }

  const handlePlaybackKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (!ready || busy || sketch || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey
      || event.shiftKey || !(target instanceof HTMLElement) || target.isContentEditable
      || target.closest('input, textarea, select, dialog')) return
    if (event.key.toLowerCase() === 'm' && !event.repeat && routeTimeline(project)) {
      event.preventDefault()
      addCue()
      return
    }
    if (target.closest('button, a, summary')) return
    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault()
      togglePlayback()
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      seek(time.current + (event.key === 'ArrowRight' ? 1 : -1))
    }
  })

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => handlePlaybackKey(event)
    window.addEventListener('keydown', onKeydown)
    return () => window.removeEventListener('keydown', onKeydown)
  }, [])

  function playFromCurrentFrame() {
    const context = narration && audio.current?.context
    if (context) void context.resume().catch(() => {
      setPlaying(false)
      setMessage('Couldn’t start audio playback. Try playing again.')
    })
    setPlaying(true)
  }

  function previewCamera(preview: CameraPreview) {
    seek(preview.start)
    setCameraPreview(preview)
    playFromCurrentFrame()
  }

  function cancelCameraPreview() {
    setPlaying(false)
    setCameraPreview(undefined)
  }

  function saveDrawing(outline: NonNullable<LandStyle['outline']>) {
    if (!sketch) return
    if (sketch.kind === 'route') {
      setLegPath(sketch.from.id, sketch.to.id, outline.ring.length ? outline.ring : undefined)
      return
    }
    if (sketch.kind === 'stop') {
      chooseCustomStop(outline.name, outline.ring[0])
      return
    }
    if (sketch.kind === 'annotation') {
      const previous = project.annotations.find(layer => layer.id === sketch.id)
      const text = outline.name
      const anchor = outline.ring[0]
      const frame = time.current
      setActiveAnnotation(sketch.id)
      setPanel('annotation')
      if (previous) {
        apply({ ...project, annotations: project.annotations.map(layer => layer.id === previous.id ? { ...layer, text, anchor } : layer) })
      } else if (project.annotations.length < maxAnnotations) {
        apply({ ...project, annotations: [...project.annotations, { id: sketch.id, text, anchor, size: 32, color: '#91f3cb',
          fade: false, start: { kind: 'time', frame }, length: Math.min(fps * 3, frames - frame) }] }, frame)
      }
      return
    }
    if (sketch.kind === 'path') {
      const previous = project.illustrations.find(layer => layer.id === sketch.id)
      const frame = Math.min(time.current, lastFrame - 1)
      const drawing = { id: sketch.id, name: outline.name, path: outline.ring }
      setActiveMotion(sketch.id)
      setPanel('motion')
      if (previous) {
        apply({ ...project, illustrations: project.illustrations.map(layer => layer.id === previous.id ? { ...layer, ...drawing } : layer) })
      } else if (project.illustrations.length < maxIllustrations) {
        apply({ ...project, illustrations: [...project.illustrations, { ...drawing, art: 'plane', size: 7, endSize: 7,
          heading: 'path', rotation: 0, start: { kind: 'time', frame }, length: Math.min(fps * 3, frames - frame), easing: 'linear' }] }, frame)
      }
      return
    }
    const style = project.land[sketch.id]
    if (!style && Object.keys(project.land).length >= maxRaisedAreas) return
    const start = Math.min(time.current, lastFrame - 1)
    const rise = Math.min(fps / 2, lastFrame - start)
    change({ land: { ...project.land, [sketch.id]: {
      ...(style ?? { height: 35, top: '#548f92', sides: '#23616c', trigger: { kind: 'time', frame: start },
        rise, hold: fps * 2, lower: fps, easing: 'inOut' }),
      outline,
    } } }, style ? undefined : (start + rise) / fps)
    sketch.onSelect?.()
  }

  function apply(next: Project, previewFrame = time.current) {
    const frame = Math.max(0, Math.min(previewFrame, frameCount(next) - 1))
    setPlaying(false)
    setSketch(undefined)
    time.current = frame
    setPosition(frame)
    setDownload(undefined)
    setMessage('')
    setTimingError('')
    setCameraPreview(undefined)
    setProject(next)
  }

  function change(next: Partial<Project>, previewTime?: number) {
    if (!Object.keys(next).length && previewTime !== undefined) {
      seek(Math.round(previewTime * fps))
      return
    }
    const updated = { ...project, ...next }
    if (next.stops) {
      updated.labels = labelsForStops(updated.labels, next.stops)
      updated.routeStyles = routeStylesForStops(updated.routeStyles, next.stops)
      const stopIds = new Set(next.stops.map(stop => stop.id))
      updated.routePaths = updated.routePaths.filter(path => stopIds.has(path.from) && stopIds.has(path.to))
      updated.stopZoom = Object.fromEntries(Object.entries(updated.stopZoom).filter(([id]) => stopIds.has(id)))
      updated.images = updated.images.map(image => image.stop && !stopIds.has(image.stop)
        ? { ...image, stop: undefined, x: 77, y: 24 } : image)
      updated.effects = { ...updated.effects, pins: Object.fromEntries(next.stops.flatMap(city =>
        Object.hasOwn(updated.effects.pins, city.id) ? [[city.id, updated.effects.pins[city.id]]] : [])) }
    }
    if (updated.preset !== 'reveal' && updated.timeline && (next.stops || next.preset)) {
      updated.timeline = resizeTimeline(updated.timeline, routeLegCount(updated))
    }
    if (next.stops || (next.preset && next.preset !== project.preset)) {
      setHistory({ past: [], future: [] })
    }
    const reset = (next.stops || next.preset) && JSON.stringify([updated.preset, activeStops(updated)]) !== routeKey
    apply(updated, reset ? 0 : previewTime === undefined ? undefined : Math.round(previewTime * fps))
  }

  function changeTimeline(timeline: Timeline | null, previewFrame?: number) {
    if (timeline && project.timeline) {
      const shots = timeline.cues.length < project.timeline.cues.length
        ? detachRemovedCues(timeline.shots, project.timeline.cues, timeline.cues)
        : timeline.shots
      if (!validCameraTrack(shots, timeline.cues, timeline.end)) {
        setTimingError('That cue change would cross another camera keyframe or overlap a camera shot.')
        return
      }
      timeline = { ...timeline, shots }
    }
    setHistory({ past: [...history.past.slice(-49), { timeline: project.timeline }], future: [] })
    apply({ ...project, timeline }, previewFrame)
  }

  function addCue() {
    const timeline = routeTimeline(project)
    if (!timeline || timeline.cues.length >= maxCues) return
    const frame = Math.min(time.current, timeline.end - 1)
    const cue = { id: crypto.randomUUID(), name: 'Cue ' + timecode(frame), frame, locked: false }
    setPanel('route')
    changeTimeline({ ...timeline, cues: [...timeline.cues, cue] }, frame)
  }

  function restoreRouteEdit(edit: RouteEdit) {
    apply({ ...project, timeline: edit.timeline, stops: edit.stops ?? project.stops, routePaths: edit.routePaths ?? project.routePaths })
    return {
      timeline: project.timeline, stops: edit.stops ? project.stops : undefined,
      routePaths: edit.routePaths ? project.routePaths : undefined,
    }
  }

  function undoTimeline() {
    const edit = history.past.at(-1)
    if (!edit) return
    const previous = restoreRouteEdit(edit)
    setHistory({ past: history.past.slice(0, -1), future: [previous, ...history.future] })
  }

  function redoTimeline() {
    const edit = history.future[0]
    if (!edit) return
    const previous = restoreRouteEdit(edit)
    setHistory({ past: [...history.past, previous], future: history.future.slice(1) })
  }

  function reorderStops(from: number, to: number) {
    const visible = activeStops(project).slice()
    if (from === to || !visible[from] || !visible[to]) return
    const indices = visible.map(city => project.stops.findIndex(stop => stop.id === city.id))
    const [moved] = visible.splice(from, 1)
    visible.splice(to, 0, moved)
    const stops = project.stops.slice()
    indices.forEach((index, slot) => { stops[index] = visible[slot] })
    setHistory({ past: [...history.past.slice(-49), { timeline: project.timeline, stops: project.stops }], future: [] })
    apply({ ...project, stops })
  }

  function setLegPath(from: string, to: string, waypoints?: Coordinate[]) {
    const previous = legWaypoints(project.routePaths, from, to)
    if (JSON.stringify(previous) === JSON.stringify(waypoints)) {
      setSketch(undefined)
      return
    }
    const remaining = project.routePaths.filter(path => path.from !== from || path.to !== to)
    const routePaths = waypoints ? [...remaining, { from, to, waypoints }] : remaining
    setHistory({ past: [...history.past.slice(-49), { timeline: project.timeline, routePaths: project.routePaths }], future: [] })
    apply({ ...project, routePaths })
  }

  function drawLegOverview(index: number, waypoints?: Coordinate[]) {
    if (!map.current) return false
    try {
      map.current.draw(time.current, project, imageAssets.assets, index, waypoints)
      return true
    } catch {
      setMapError('The map could not display the leg overview.')
      setReady(false)
      return false
    }
  }

  function openLegPath(index: number) {
    const stops = activeStops(project)
    const from = stops[index]
    const to = stops[index + 1]
    if (!ready || !from || !to) return
    cancelCameraPreview()
    if (!drawLegOverview(index)) return
    setSketch({ kind: 'route', id: 'leg-path', name: from.name + ' to ' + to.name, from, to, index,
      waypoints: legWaypoints(project.routePaths, from.id, to.id) ?? [] })
  }

  function openStopPicker(index: number) {
    if (index === project.stops.length) {
      if (project.stops.length >= maxStops) return
      const finalArrival = routeTimeline(project)?.legs.at(-1)?.arrival
      if (finalArrival === maxTimelineFrames - 1) {
        setMessage('Move the final arrival earlier to make room for a new route leg.')
        return
      }
    }
    setPlaying(false)
    setPickerIndex(index)
  }

  function chooseCustomStop(name: string, [longitude, latitude]: Coordinate) {
    if (pickerIndex === undefined) return
    chooseCity(createCustomStop(name, longitude, latitude, project.stops[pickerIndex]))
  }

  function chooseCity(city: City) {
    if (pickerIndex === undefined) return
    const stops = [...project.stops]
    stops[pickerIndex] = city
    change({ stops })
    setPickerIndex(undefined)
  }

  async function importProject(file: File) {
    try {
      if (file.size > maxProjectBytes) throw new Error('This is too large to be a Route Studio project file.')
      const imported = parseProject(await file.text())
      imageRequest.current += 1
      setImageLoading(false)
      setImageError('')
      setImageTarget(undefined)
      setActiveImage(undefined)
      setActiveMotion(undefined)
      setActiveAnnotation(undefined)
      apply(imported, 0)
      voiceover.clear()
      setHistory({ past: [], future: [] })
      setMessage('Project opened.')
    } catch {
      setMessage('Couldn’t open that file. Choose a Route Studio project JSON.')
    }
  }

  async function addImage(file: File, target: ArtworkTarget = { kind: 'image' }) {
    const request = ++imageRequest.current
    setImageTarget(target)
    setImageLoading(true)
    setImageError('')
    setPlaying(false)
    try {
      const data = await prepareOverlay(file)
      if (request !== imageRequest.current) return
      const current = projectRef.current!
      let next: Project
      let at = Math.min(time.current, frameCount(current) - 1)
      let imageId: string | undefined
      switch (target.kind) {
        case 'pin': {
          if (!current.stops.some(city => city.id === target.id)) return
          const pins = current.effects.pins
          const previous = Object.hasOwn(pins, target.id) ? pins[target.id] : undefined
          const pin = previous ? { ...previous, image: data } : { ...defaultPinStyle(target.id), size: 48, image: data }
          const start = resolveTrigger(current, pin.trigger)
          if (start !== undefined) at = pin.effect === 'static' ? start : start + pin.duration
          next = { ...current, effects: { ...current.effects, pins: { ...pins, [target.id]: pin } } }
          break
        }
        case 'illustration':
          if (!current.illustrations.some(layer => layer.id === target.id)) return
          next = { ...current, illustrations: current.illustrations.map(layer =>
            layer.id === target.id ? { ...layer, image: data } : layer) }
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
      if (imageId) setActiveImage(imageId)
      apply(next, at)
    } catch (error) {
      if (request === imageRequest.current) setImageError(error instanceof Error ? error.message : 'Couldn’t import this image.')
    } finally {
      if (request === imageRequest.current) setImageLoading(false)
    }
  }

  function exportProject() {
    const file = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
    const url = downloadFile(file, fileStem(project) + '.route.json')
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    setMessage('Project file saved.')
  }

  async function downloadVideo(kind: NonNullable<typeof exportKind>) {
    if (!map.current || !overlay.current || busy || sketch || cameraPreview || imageLoading || !imageAssets.ready) return
    const current = map.current
    const canvas = overlay.current
    setPlaying(false)
    setExportKind(kind)
    setProgress(0)
    setMessage('')
    setDownload(undefined)
    try {
      const exportMedia = kind === 'pack'
        ? (await import('../map/editPack')).exportEditPack
        : (await import('../map/export')).exportFlight
      const file = await exportMedia(current, canvas, project, imageAssets.assets, setProgress)
      const suffix = kind === 'pack' ? '-capcut-edit-pack.zip' : '-' + project.format + '.mp4'
      const name = fileStem(project) + suffix
      const url = downloadFile(file, name)
      setDownload({ url, name })
      setMessage(kind === 'pack' ? 'CapCut edit pack ready. Extract the ZIP and open START-HERE.txt.' : 'MP4 ready to import into CapCut.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The export failed. Try again.')
    } finally {
      setExportKind(undefined)
    }
  }

  const canExport = ready && !busy && !sketch && !imageLoading && imageAssets.ready && !cameraPreview

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><Globe2 size={21} /></span> Route Studio</div>
        <div className="studio-project">
          <h1 title={projectName(project)}>{projectName(project)}</h1>
          <span>{presets[project.preset].label} <i /> {localSaved ? 'Saved locally' : 'Browser storage unavailable'}</span>
        </div>
        <div className="project-actions">
          <button type="button" className="secondary-button" aria-label="Open project" title="Open project" disabled={busy || Boolean(sketch)}
            onClick={() => openFile.current?.click()}><FolderOpen size={16} /><span>Open</span></button>
          <button type="button" className="secondary-button" aria-label="Save project" title="Save project" disabled={busy || Boolean(sketch)}
            onClick={exportProject}><Save size={16} /><span>Save</span></button>
          <button type="button" className="secondary-button" disabled={!canExport} aria-label="Download CapCut edit pack" title="Download CapCut edit pack"
            onClick={() => { void downloadVideo('pack') }}><Package size={16} /><span>CapCut pack</span></button>
          <button type="button" className="export-button" disabled={!canExport} onClick={() => { void downloadVideo('mp4') }}>
            <ArrowDownToLine size={17} /> {exportKind === 'mp4' ? 'Rendering… ' + Math.floor(progress * 100) + '%' : 'Download MP4'}
          </button>
          <input ref={openFile} hidden type="file" accept=".json,application/json" aria-label="Open project file" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file && !busy) void importProject(file)
          }} />
        </div>
      </header>

      <section className="workspace" ref={layout.workspace} style={layout.style} aria-label="Map animation project">
        <div className="editor" ref={layout.editor} data-preview-focus={layout.focused}>
          <ProjectPanel project={project} busy={busy || Boolean(sketch)} onChange={change} onPick={openStopPicker}
            onLegTiming={changeTimeline} ready={ready} onLegPath={openLegPath} onResetLegPath={setLegPath}
            order={{
              onMove: reorderStops, onUndo: undoTimeline, onRedo: redoTimeline,
              canUndo: Boolean(history.past.at(-1)?.stops), canRedo: Boolean(history.future[0]?.stops),
            }}
            onRemove={index => change({ stops: project.stops.filter((_, i) => i !== index) })}
            onTiming={() => {
              setPanel('route')
              document.getElementById('dock-route-control')?.focus()
            }} />
          <WorkspaceDivider side="left" controls="project-panel" {...layout.controls('left')} />
          <section className="preview card" id="preview-panel" aria-label="Animation preview">
            <div className="panel-bar">
              <h2>{cameraPreview ? 'Camera preset preview' : 'Preview'}</h2>
              <span className="preview-map-view">{mapViews[project.view]}</span>
              <MapStylePicker style={project.mapStyle} view={project.view} disabled={busy || Boolean(sketch)}
                onChange={mapStyle => {
                  setPlaying(false)
                  setDownload(undefined)
                  setMessage('')
                  setProject(current => ({ ...current, mapStyle }))
                }} />
              <select className="preview-format" aria-label="Preview aspect ratio" title={width + ' × ' + height}
                disabled={busy || Boolean(sketch)} value={project.format}
                onChange={event => change({ format: event.target.value as Format })}>
                {Object.entries(formats).map(([id, format]) => <option value={id} key={id}>{format.label} · {format.name}</option>)}
              </select>
              <div className="preview-layout-actions">
                <button type="button" className="icon-button" onClick={layout.reset} title="Reset panel sizes" aria-label="Reset panel sizes">
                  <PanelTop size={16} />
                </button>
                <button type="button" className="icon-button" aria-label="Focus preview" aria-pressed={layout.focused}
                  title={layout.focused ? 'Restore side panels' : 'Hide side panels to focus on the preview'}
                  onClick={() => layout.setFocused(!layout.focused)}>
                  {layout.focused ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
              </div>
            </div>
            <div className="viewport" ref={frame}>
              <div className="stage" ref={stage} style={{ width, height, transform: 'translate(-50%, -50%) scale(' + scale + ')' }}>
                <div className="globe" ref={host} />
                <canvas className="overlay" ref={overlay} width={width} height={height} />
              </div>
              {!ready && <div className="loading" role="status">{mapError || 'Loading map…'}</div>}
              {busy && <div className="loading" role="status">
                {exportKind === 'pack' ? 'Building CapCut edit pack' : 'Rendering video'} · {Math.floor(progress * 100)}%
              </div>}
            </div>
            {sketch && stage.current ? <RegionSketch stage={stage.current} width={width} height={height} scale={scale}
              request={sketch} pick={(x, y) => map.current?.pickGround?.(x, y)}
              projectPoint={([longitude, latitude]) => {
                const point = map.current?.projectGround(longitude, latitude)
                return point ? { x: point.x / width, y: point.y / height } : undefined
              }}
              onFitPath={waypoints => {
                if (sketch.kind !== 'route') return
                drawLegOverview(sketch.index, waypoints)
                setSketch({ ...sketch, overviewWaypoints: waypoints })
              }}
              onSave={saveDrawing} onCancel={() => setSketch(undefined)} /> : <div className="transport">
              <button type="button" className="reset" aria-label="Restart" title="Restart" disabled={!ready || busy} onClick={() => seek(0)}><RotateCcw size={16} /></button>
              <button type="button" className="reset frame-step" aria-label="Previous frame" title="Previous frame (←)" disabled={!ready || busy || position === 0}
                onClick={() => seek(position - 1)}><StepBack size={16} /></button>
              <button type="button" className="play" aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (Space)' : 'Play (Space)'}
                disabled={!ready || busy} onClick={togglePlayback}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
              <button type="button" className="reset frame-step" aria-label="Next frame" title="Next frame (→)" disabled={!ready || busy || position === lastFrame}
                onClick={() => seek(position + 1)}><StepForward size={16} /></button>
              <input aria-label="Playback position" type="range" min={0} max={lastFrame} step={1} value={position} disabled={!ready || busy}
                aria-valuetext={timecode(position)} onChange={event => seek(Number(event.target.value))}
                style={{ '--played': position / lastFrame * 100 + '%' } as React.CSSProperties} />
              <output>{timecode(position)} <span>/ {timecode(frames)}</span></output>
            </div>}
          </section>

          <WorkspaceDivider side="right" controls="settings-panel" {...layout.controls('right')} />
          <Controls project={project} ready={ready} busy={busy || Boolean(sketch)} tab={inspector} onTab={setInspector} onChange={change}
            pinArtwork={{
              import: (id, file) => { void addImage(file, { kind: 'pin', id }) },
              importing: imageLoading,
              pinId: imageTarget?.kind === 'pin' ? imageTarget.id : undefined,
              error: imageTarget?.kind === 'pin' ? imageError : '',
              failed: imageAssets.failed,
            }}
            onDraw={request => {
              if (!map.current?.pickGround) return
              cancelCameraPreview()
              setSketch(request)
            }}
            onPreview={start => {
              setCameraPreview(undefined)
              seek(Math.max(0, start - Math.round(fps / 5)))
              playFromCurrentFrame()
            }} />
        </div>

        {message && <p className="status export-status" role="status">{message} {download && <a href={download.url} download={download.name}>Download again</a>}</p>}

        <WorkspaceDivider side="height" controls="preview-panel timeline-panel" {...layout.controls('height')} />
        <div className="timeline-dock card" id="timeline-panel" inert={Boolean(sketch)}>
          <input type="file" accept="audio/*,.wav,.mp3,.m4a" hidden ref={voiceoverFile} aria-label="Local voiceover file"
            onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file && !busy) {
                seek(time.current)
                setPanel('voiceover')
                void voiceover.open(file)
              }
            }} />
          <TimelineOverview project={previewProject} position={position} narration={narration}
            voiceoverStart={voiceoverStart} ready={ready && !busy} busy={busy} onSeek={seek}
            onImport={() => voiceoverFile.current?.click()} onAddCue={addCue}
            onImage={(id, at) => { setActiveImage(id); setPanel('images'); seek(at) }}
            onMotion={(id, at) => { setActiveMotion(id); setPanel('motion'); seek(at) }}
            onAnnotation={(id, at) => { setActiveAnnotation(id); setPanel('annotation'); seek(at) }}
            onMoveCue={(cue, at) => {
              const timeline = routeTimeline(project)
              if (!timeline || cue.frame === at) return
              setPanel('route')
              changeTimeline({ ...timeline, cues: timeline.cues.map(item => item.id === cue.id ? { ...item, frame: at } : item) }, at)
            }}
            onOpen={lane => {
              if (lane === 'graphics') {
                setInspector('graphics')
                layout.setFocused(false)
              } else setPanel(lane)
            }} />
          <div className="dock-nav" role="group" aria-label="Timeline editing sections">
            {Object.entries(timelinePanels).map(([id, { label, icon: Icon }]) => (
              <button type="button" key={id} id={'dock-' + id + '-control'} aria-pressed={panel === id} aria-controls={'timing-' + id}
                onClick={() => setPanel(id as TimelinePanel)}><Icon size={15} />{label}</button>
            ))}
          </div>
          <div className="dock-detail" id="timing-route" hidden={panel !== 'route'}>
            {project.preset === 'reveal' ? <p className="setting-description">Set the reveal duration under Video.</p>
              : <TimelineEditor key={'timeline:' + routeKey} project={project} busy={busy}
                onSeek={seek} onChange={changeTimeline} onUndo={undoTimeline} onRedo={redoTimeline}
                canUndo={history.past.length > 0} canRedo={history.future.length > 0} timingError={timingError} />}
          </div>
          <div className="dock-detail" id="timing-voiceover" hidden={panel !== 'voiceover'}>
            <NarrationPanel track={voiceover} start={voiceoverStart} ready={ready} busy={busy}
              frames={frames} position={position} onSeek={seek} playing={playing} onPlay={togglePlayback}
              onImport={() => voiceoverFile.current?.click()} onOffset={narrationStart => apply({ ...project, narrationStart }, narrationStart)} />
          </div>
          <div className="dock-detail" id="timing-camera" hidden={panel !== 'camera'}>
            <CameraPresetEditor key={'camera:' + routeKey} project={project} ready={ready} busy={busy} position={position}
              previewing={Boolean(cameraPreview)} getPose={frame => map.current?.cameraPose(frame, project)}
              onPreview={previewCamera} onCancel={cancelCameraPreview} onSeek={seek}
              onChange={(shots, frame) => { if (project.timeline) changeTimeline({ ...project.timeline, shots }, frame) }} />
          </div>
          <div className="dock-detail" id="timing-images" hidden={panel !== 'images'}>
            <ImageLayers project={project} active={activeImage} busy={busy} importing={imageLoading} error={(imageTarget?.kind === 'pin' ? '' : imageError) || imageAssets.error}
              onImport={file => { void addImage(file) }} onSelect={(id, at) => {
                setActiveImage(id)
                if (at !== undefined) seek(at)
              }}
              onChange={(images, at) => { setImageError(''); apply({ ...project, images }, at) }} />
          </div>
          <div className="dock-detail" id="timing-motion" hidden={panel !== 'motion'}>
            <Illustrations project={project} active={activeMotion} ready={ready} busy={busy} importing={imageLoading} error={(imageTarget?.kind === 'pin' ? '' : imageError) || imageAssets.error}
              onDraw={layer => {
                if (!map.current) return
                cancelCameraPreview()
                setSketch({ id: layer?.id ?? crypto.randomUUID(), name: layer?.name ?? 'Moving illustration', kind: 'path' })
              }}
              onSelect={(id, at) => { setActiveMotion(id); if (at !== undefined) seek(at) }}
              onChange={(illustrations, at) => { setImageError(''); apply({ ...project, illustrations }, at) }}
              onImport={(id, file) => { void addImage(file, { kind: 'illustration', id }) }} />
          </div>
          <div className="dock-detail" id="timing-annotation" hidden={panel !== 'annotation'}>
            <Annotations project={project} active={activeAnnotation} ready={ready} busy={busy}
              onPlace={layer => {
                cancelCameraPreview()
                setSketch({ id: layer?.id ?? crypto.randomUUID(), name: layer?.text ?? '', kind: 'annotation' })
              }}
              onSelect={(id, at) => { setActiveAnnotation(id); if (at !== undefined) seek(at) }}
              onChange={(annotations, at) => apply({ ...project, annotations }, at)} />
          </div>
        </div>

        <footer>
          <span>Map data by Natural Earth · Flags by <a href="https://github.com/jdecked/twemoji">Twemoji</a> and <a href="https://github.com/lipis/flag-icons">Flag Icons</a></span>
        </footer>
      </section>
      {pickerIndex !== undefined && (
        <CityPicker title={pickerIndex === project.stops.length ? 'Add a stop' : 'Choose a stop'}
          current={project.stops[pickerIndex]}
          unavailable={new Set(project.stops.filter((_, index) => index !== pickerIndex).map(city => city.id))}
          onSelect={chooseCity} onClose={() => setPickerIndex(undefined)} onCustom={chooseCustomStop}
          picking={sketch?.kind === 'stop'} mapReady={ready && Boolean(map.current?.pickGround)}
          onPickMap={name => {
            cancelCameraPreview()
            setSketch({ id: 'route-stop', kind: 'stop', name: name.trim() || 'Custom stop' })
          }} />
      )}
    </main>
  )
}
