import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { ArrowDownToLine, FolderOpen, Globe2, Map as MapIcon, Plus, Redo2, Save, Undo2 } from 'lucide-react'
import {
  activeStops, assetUrl, createCustomStop, downloadFile, fileStem, formats, labelsForStops, loadProject, mapViews, maxStops, parseProject, presets,
  projectName, saveProject, type City, type Format, type Project,
} from '../project'
import { createTimeline, fps, frameCount, maxCues, maxTimelineFrames, resizeTimeline, routeLegCount, routeTimeline, timecode, type Timeline } from '../timeline'
import { detachRemovedCues, validCameraTrack, type CameraPose, type CameraPreset, type CameraShot } from '../cameraTrack'
import { maxProjectBytes, routeStylesForStops } from '../layers'
import { artworkSources } from '../artwork'
import { legWaypoints } from '../routePaths'
import type { Coordinate } from '../map/geography'
import { maxAnnotations } from '../annotations'
import { maxIllustrations } from '../illustrations'
import { maxRaisedAreas, type LandStyle } from '../land'
import { createDefaultOverlay, maxAttackArrows, maxNewsOverlays, maxStrikeMarkers, type OverlayKind } from '../newsLayers'
import { maxControlZones, maxRangeRings, maxUnitSymbols } from '../newsPack2'
import { RegionSketch, type SketchRequest } from './RegionSketch'
import type { CameraPreview } from './CameraPresets'
import { CityPicker } from './CityPicker'
import { useImageAssets } from './useImageAssets'
import { MapStylePicker } from './MapStylePicker'
import { useNarration } from './Narration'
import { TimelineOverview } from './TimelineOverview'
import { addCameraShotAt, applyClipEdit, changeCameraShotPreset, retimeCameraKey, type ClipEdit } from './timelineActions'
import { useWorkspaceLayout, WorkspaceDivider } from './WorkspaceLayout'
import { LayersPanel } from './LayersPanel'
import { CanvasOverlay, type GuideMode } from './CanvasOverlay'
import { CanvasToolbar, ShortcutsModal } from './CanvasToolbar'
import { applyCanvasMove, clampCameraPose, duplicateCanvasItem, setCameraKeyFromPose, type CanvasHandle } from './canvasActions'
import { CoachTour, shouldShowCoachTour } from './CoachTour'
import { ExportDialog } from './ExportDialog'
import { importGeoData } from './geoImport'
import { InspectorPanel } from './InspectorPanel'
import { StartScreen } from './StartScreen'
import type { Selection } from './state/selection'
import { applyBrandKit, deleteBrandKit, loadBrandKits, saveBrandKit, type BrandKit } from './state/brandKits'
import { deleteCustomTemplate, loadCustomTemplates, saveCustomTemplate, type CustomTemplate } from './state/customTemplates'
import { loadRecentProjects, removeRecentProject, saveRecentProject, type RecentProject } from './state/recentProjects'
import { useProjectHistory } from './state/useProjectHistory'
import { useMapRenderer } from './hooks/useMapRenderer'
import { usePlayback } from './hooks/usePlayback'
import { useExport, type ExportKind } from './hooks/useExport'
import { useArtworkImport } from './hooks/useArtworkImport'
import { strings } from '../strings'

export function Studio() {
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const openFile = useRef<HTMLInputElement>(null)
  const voiceoverFile = useRef<HTMLInputElement>(null)
  const imageFile = useRef<HTMLInputElement>(null)
  const geoFile = useRef<HTMLInputElement>(null)
  const projectRef = useRef<Project>(null)
  const time = useRef(0)

  const history = useProjectHistory(loadProject)
  const { project } = history
  const [selection, setSelection] = useState<Selection>(undefined)
  const [cameraPreview, setCameraPreview] = useState<CameraPreview>()
  const [timingError, setTimingError] = useState('')
  const [scale, setScale] = useState(0)
  const [sketch, setSketch] = useState<SketchRequest>()
  const [message, setMessage] = useState('')
  const layout = useWorkspaceLayout(Boolean(message))
  const [localSaved, setLocalSaved] = useState(true)
  const [pickerIndex, setPickerIndex] = useState<number>()
  const [exportOpen, setExportOpen] = useState(false)
  const [showShortcuts, setShowShortcuts] = useState(false)
  const [showStart, setShowStart] = useState(false)
  const [showTour, setShowTour] = useState(shouldShowCoachTour)
  const [recents, setRecents] = useState(loadRecentProjects)
  const [brandKits, setBrandKits] = useState(loadBrandKits)
  const [customTemplates, setCustomTemplates] = useState(loadCustomTemplates)
  const [guideMode, setGuideMode] = useState<GuideMode>('none')
  const [freeCameraPose, setFreeCameraPose] = useState<CameraPose>()

  const exporter = useExport()
  const artworkImport = useArtworkImport()
  const { busy } = exporter
  const { images, illustrations, effects } = project
  const artwork = useMemo(() => artworkSources({ images, illustrations, effects }), [images, illustrations, effects])
  const imageAssets = useImageAssets(artwork)
  const voiceover = useNarration()
  const { width, height } = formats[project.format]
  const frames = frameCount(project)
  const lastFrame = frames - 1
  const voiceoverStart = Math.min(project.narrationStart, lastFrame)
  const previewProject = useMemo(() => {
    if (freeCameraPose && project.preset !== 'reveal') {
      const base = routeTimeline(project) ?? createTimeline(routeLegCount(project), frames)
      const freeShot: CameraShot = {
        id: 'free-camera-preview',
        preset: 'hold',
        keys: [
          { ...freeCameraPose, frame: 0, easing: 'linear' },
          { ...freeCameraPose, frame: Math.max(1, base.end - 1), easing: 'linear' },
        ],
      }
      return { ...project, timeline: { ...base, shots: [freeShot] } }
    }
    if (cameraPreview && project.timeline) {
      return { ...project, timeline: { ...project.timeline, shots: cameraPreview.shots } }
    }
    return project
  }, [project, cameraPreview, freeCameraPose, frames])
  const playbackEnd = cameraPreview ? cameraPreview.end + 1 : frames
  const focusLeg = sketch?.kind === 'route' ? sketch.index : undefined
  const overviewWaypoints = sketch?.kind === 'route' ? sketch.overviewWaypoints : undefined

  const renderer = useMapRenderer({ host, overlay, project, projectRef, time, imageAssets: imageAssets.assets })
  const { map, ready, mapError, routeKey } = renderer

  const playback = usePlayback({
    map, time, ready, busy, project: previewProject, assets: imageAssets.assets,
    voiceover, voiceoverStart, firstFrame: cameraPreview?.start ?? 0, playbackEnd, lastFrame,
    focusLeg, overviewWaypoints,
    onRenderError: renderer.fail,
    onAudioError: setMessage,
  })
  const { position, playing, seek } = playback

  useEffect(() => {
    projectRef.current = project
    setLocalSaved(saveProject(project))
  }, [project])

  useEffect(() => {
    const element = frame.current!
    const observer = new ResizeObserver(() => setScale(Math.min(element.clientWidth / width, element.clientHeight / height)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [width, height])

  function clearTransientState() {
    setSketch(undefined)
    exporter.clearDownload()
    setMessage('')
    setTimingError('')
    setCameraPreview(undefined)
    setFreeCameraPose(undefined)
  }

  function apply(next: Project, previewFrame = time.current, { merge = true }: { merge?: boolean } = {}) {
    const targetFrame = Math.max(0, Math.min(previewFrame, frameCount(next) - 1))
    seek(targetFrame, frameCount(next) - 1)
    clearTransientState()
    history.commit(next, { merge })
  }

  function selectItem(next: Selection, frameIndex?: number) {
    setSelection(next)
    if (next !== undefined && layout.rightCollapsed) layout.setRightCollapsed(false)
    if (frameIndex !== undefined) seek(frameIndex)
  }

  function undo() {
    if (!history.canUndo || busy || sketch) return
    playback.pause()
    clearTransientState()
    history.undo()
  }

  function redo() {
    if (!history.canRedo || busy || sketch) return
    playback.pause()
    clearTransientState()
    history.redo()
  }

  function deleteSelected() {
    if (!selection) return
    switch (selection.kind) {
      case 'annotation':
        apply({ ...project, annotations: project.annotations.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'image':
        apply({ ...project, images: project.images.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'motion':
        apply({ ...project, illustrations: project.illustrations.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'arrow':
        apply({ ...project, arrows: project.arrows.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'strike':
        apply({ ...project, strikes: project.strikes.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'overlay':
        apply({ ...project, overlays: project.overlays.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'zone':
        apply({ ...project, zones: project.zones.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'range':
        apply({ ...project, rangeRings: project.rangeRings.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'unit':
        apply({ ...project, units: project.units.filter(item => item.id !== selection.id) }, undefined, { merge: false })
        setSelection(undefined)
        return
      case 'country': {
        if (!Object.hasOwn(project.effects.countries, selection.id)) return
        const countries = { ...project.effects.countries }
        delete countries[selection.id]
        apply({ ...project, effects: { ...project.effects, countries } }, undefined, { merge: false })
        setSelection(undefined)
        return
      }
      case 'area': {
        if (!Object.hasOwn(project.land, selection.id)) return
        const land = { ...project.land }
        delete land[selection.id]
        apply({ ...project, land }, undefined, { merge: false })
        setSelection(undefined)
        return
      }
      case 'cue': {
        const timeline = routeTimeline(project)
        const cue = timeline?.cues.find(item => item.id === selection.id)
        if (!timeline || !cue || cue.locked) return
        changeTimeline({ ...timeline, cues: timeline.cues.filter(item => item.id !== cue.id) })
        setSelection(undefined)
        return
      }
      case 'shot': {
        const timeline = routeTimeline(project)
        if (!timeline || selection.id === 'new') return
        changeTimeline({ ...timeline, shots: timeline.shots.filter(shot => shot.id !== selection.id) })
        setSelection(undefined)
        return
      }
      case 'stop': {
        const stops = activeStops(project)
        if (project.preset !== 'journey' || stops.length <= 2) return
        const index = project.stops.findIndex(stop => stop.id === selection.id)
        if (index === -1) return
        change({ stops: project.stops.filter((_, i) => i !== index) })
        setSelection(undefined)
      }
    }
  }

  const handlePlaybackKey = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (event.key === 'Escape') {
      if (showStart) { setShowStart(false); return }
      if (showShortcuts) { setShowShortcuts(false); return }
      if (exportOpen && !busy) { setExportOpen(false); return }
      if (showTour) { setShowTour(false); return }
      if (freeCameraPose) { setFreeCameraPose(undefined); return }
      if (sketch) { setSketch(undefined); return }
      if (selection) { setSelection(undefined); return }
    }
    if (!ready || busy || sketch || event.defaultPrevented || !(target instanceof HTMLElement)
      || target.isContentEditable || target.closest('input, textarea, select, dialog')) return

    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'd') {
      event.preventDefault()
      const duplicated = duplicateCanvasItem(project, selection)
      if (duplicated) {
        selectItem(duplicated.selection)
        apply(duplicated.project, time.current, { merge: false })
      }
      return
    }

    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
      return
    }
    if (event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'y') {
      event.preventDefault()
      redo()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return

    if (event.key === '?' || (event.key === '/' && event.shiftKey)) {
      event.preventDefault()
      setShowShortcuts(value => !value)
      return
    }
    if (event.shiftKey) return

    if (event.key === '[') {
      event.preventDefault()
      layout.toggleLeft()
      return
    }
    if (event.key === ']') {
      event.preventDefault()
      layout.toggleRight()
      return
    }
    if (event.key.toLowerCase() === 'm' && !event.repeat && project.preset !== 'reveal') {
      event.preventDefault()
      addCue()
      return
    }
    if (target.closest('button, a, summary')) return
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      deleteSelected()
      return
    }
    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault()
      playback.toggle()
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

  function previewCamera(preview: CameraPreview) {
    seek(preview.start)
    setCameraPreview(preview)
    playback.play()
  }

  function cancelCameraPreview() {
    playback.pause()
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
      const at = time.current
      selectItem({ kind: 'annotation', id: sketch.id })
      if (previous) {
        apply({ ...project, annotations: project.annotations.map(layer => layer.id === previous.id ? { ...layer, text, anchor } : layer) }, at, { merge: false })
      } else if (project.annotations.length < maxAnnotations) {
        apply({ ...project, annotations: [...project.annotations, { id: sketch.id, text, anchor, size: 32, color: '#91f3cb',
          fade: false, start: { kind: 'time', frame: at }, length: Math.min(fps * 3, frames - at) }] }, at, { merge: false })
      }
      return
    }
    if (sketch.kind === 'path') {
      const previous = project.illustrations.find(layer => layer.id === sketch.id)
      const at = Math.min(time.current, lastFrame - 1)
      const drawing = { id: sketch.id, name: outline.name, path: outline.ring }
      selectItem({ kind: 'motion', id: sketch.id })
      if (previous) {
        apply({ ...project, illustrations: project.illustrations.map(layer => layer.id === previous.id ? { ...layer, ...drawing } : layer) }, at, { merge: false })
      } else if (project.illustrations.length < maxIllustrations) {
        apply({ ...project, illustrations: [...project.illustrations, { ...drawing, art: 'plane', size: 7, endSize: 7,
          heading: 'path', rotation: 0, start: { kind: 'time', frame: at }, length: Math.min(fps * 3, frames - at), easing: 'linear' }] }, at, { merge: false })
      }
      return
    }
    if (sketch.kind === 'arrow') {
      const previous = project.arrows.find(layer => layer.id === sketch.id)
      const at = Math.min(time.current, lastFrame)
      const drawLength = Math.min(Math.round(fps * 1.5), Math.max(1, frames - at))
      selectItem({ kind: 'arrow', id: sketch.id })
      if (previous) {
        apply({ ...project, arrows: project.arrows.map(layer => layer.id === previous.id ? { ...layer, name: outline.name, path: outline.ring } : layer) }, at, { merge: false })
      } else if (project.arrows.length < maxAttackArrows) {
        const nextArrow = {
          id: sketch.id, name: outline.name, path: outline.ring, color: '#e04f4f', style: 'solid' as const,
          width: 24, taper: true, start: { kind: 'time' as const, frame: at }, drawLength,
          holdLength: Math.max(0, frames - at - drawLength), easing: 'inOut' as const,
        }
        apply({ ...project, arrows: [...project.arrows, nextArrow] }, Math.min(lastFrame, at + drawLength), { merge: false })
      }
      return
    }
    if (sketch.kind === 'strike') {
      const previous = project.strikes.find(layer => layer.id === sketch.id)
      const at = Math.min(time.current, lastFrame)
      selectItem({ kind: 'strike', id: sketch.id })
      if (previous) {
        apply({ ...project, strikes: project.strikes.map(layer => layer.id === previous.id ? { ...layer, name: outline.name, points: outline.ring } : layer) }, at, { merge: false })
      } else if (project.strikes.length < maxStrikeMarkers) {
        const duration = Math.round(fps * 1.4)
        const nextStrike = {
          id: sketch.id, name: outline.name, points: outline.ring, color: '#e04f4f', size: 48,
          rings: 3, icon: 'burst' as const, start: { kind: 'time' as const, frame: at },
          duration, stagger: outline.ring.length > 1 ? 6 : 0, linger: true,
        }
        apply({ ...project, strikes: [...project.strikes, nextStrike] }, Math.min(lastFrame, at + Math.round(duration * 0.25)), { merge: false })
      }
      return
    }
    if (sketch.kind === 'zone') {
      const previous = project.zones.find(layer => layer.id === sketch.id)
      const at = Math.min(time.current, lastFrame)
      const neutral = project.editorial.neutralDefaults
      selectItem({ kind: 'zone', id: sketch.id })
      if (previous) {
        apply({ ...project, zones: project.zones.map(layer => layer.id === previous.id ? { ...layer, name: outline.name, ring: outline.ring } : layer) }, at, { merge: false })
      } else if (project.zones.length < maxControlZones) {
        apply({
          ...project,
          zones: [...project.zones, {
            id: sketch.id, name: outline.name, ring: outline.ring,
            fill: neutral ? '#f2b84b' : '#e04f4f', opacity: 0.28, border: neutral ? '#f2b84b' : '#ff8a80',
            hatch: 'diagonal', frontLine: 'jagged', start: { kind: 'time', frame: at },
            length: Math.max(1, frames - at), morphDelay: Math.round(fps * 0.5), morphDuration: Math.min(fps * 3, Math.max(1, frames - at)),
            source: '', asOf: '',
          }],
        }, at, { merge: false })
      }
      return
    }
    if (sketch.kind === 'zoneMorph') {
      const previous = project.zones.find(layer => layer.id === sketch.id)
      if (!previous) return
      const at = Math.min(lastFrame, (routeTimeline(project) ? frames : frames) - 1)
      selectItem({ kind: 'zone', id: sketch.id })
      apply({ ...project, zones: project.zones.map(layer => layer.id === previous.id ? { ...layer, morphRing: outline.ring } : layer) }, at, { merge: false })
      return
    }
    if (sketch.kind === 'range') {
      const previous = project.rangeRings.find(layer => layer.id === sketch.id)
      const at = Math.min(time.current, lastFrame)
      selectItem({ kind: 'range', id: sketch.id })
      if (previous) {
        apply({ ...project, rangeRings: project.rangeRings.map(layer => layer.id === previous.id ? { ...layer, name: outline.name, center: outline.ring[0] } : layer) }, at, { merge: false })
      } else if (project.rangeRings.length < maxRangeRings) {
        apply({
          ...project,
          rangeRings: [...project.rangeRings, {
            id: sketch.id, name: outline.name, center: outline.ring[0], radiusKm: 300, unit: 'km',
            color: project.editorial.neutralDefaults ? '#f2b84b' : '#e04f4f', fillOpacity: 0.12,
            sweep: true, showLabel: true, start: { kind: 'time', frame: at }, length: Math.max(1, frames - at),
          }],
        }, at, { merge: false })
      }
      return
    }
    if (sketch.kind === 'unit') {
      const previous = project.units.find(layer => layer.id === sketch.id)
      const at = Math.min(time.current, lastFrame)
      selectItem({ kind: 'unit', id: sketch.id })
      if (previous) {
        apply({ ...project, units: project.units.map(layer => layer.id === previous.id ? { ...layer, name: outline.name, position: outline.ring[0] } : layer) }, at, { merge: false })
      } else if (project.units.length < maxUnitSymbols) {
        apply({
          ...project,
          units: [...project.units, {
            id: sketch.id, name: outline.name, position: outline.ring[0], symbol: 'infantry',
            affiliation: project.editorial.neutralDefaults ? 'neutral' : 'friendly',
            size: 38, showLabel: true, start: { kind: 'time', frame: at }, length: Math.max(1, frames - at),
          }],
        }, at, { merge: false })
      }
      return
    }
    const style = project.land[sketch.id]
    if (!style && Object.keys(project.land).length >= maxRaisedAreas) return
    const start = Math.min(time.current, lastFrame - 1)
    const rise = Math.min(fps / 2, lastFrame - start)
    selectItem({ kind: 'area', id: sketch.id })
    change({ land: { ...project.land, [sketch.id]: {
      ...(style ?? { height: 35, top: '#548f92', sides: '#23616c', trigger: { kind: 'time', frame: start },
        rise, hold: fps * 2, lower: fps, easing: 'inOut' }),
      outline,
    } } }, style ? undefined : (start + rise) / fps)
    sketch.onSelect?.()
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
    const reset = (next.stops || next.preset) && JSON.stringify([updated.preset, activeStops(updated)]) !== routeKey
    apply(updated, reset ? 0 : previewTime === undefined ? undefined : Math.round(previewTime * fps))
  }

  function changeTimeline(timeline: Timeline | null, previewFrame?: number) {
    if (timeline && project.timeline) {
      const shots = timeline.cues.length < project.timeline.cues.length
        ? detachRemovedCues(timeline.shots, project.timeline.cues, timeline.cues)
        : timeline.shots
      if (!validCameraTrack(shots, timeline.cues, timeline.end)) {
        setTimingError(strings.status.cueConflict)
        return
      }
      timeline = { ...timeline, shots }
    }
    apply({ ...project, timeline }, previewFrame)
  }

  function addCue() {
    if (project.preset === 'reveal') return
    const timeline = routeTimeline(project) ?? createTimeline(routeLegCount(project), frames)
    if (timeline.cues.length >= maxCues) return
    const at = Math.min(time.current, timeline.end - 1)
    const cue = { id: crypto.randomUUID(), name: 'Cue ' + timecode(at), frame: at, locked: false }
    selectItem({ kind: 'cue', id: cue.id })
    changeTimeline({ ...timeline, cues: [...timeline.cues, cue] }, at)
  }

  function handleEditClip(edit: ClipEdit, options?: { moveCueId?: string, unlinkTrigger?: boolean }) {
    const next = applyClipEdit(project, edit, options)
    if (!next) {
      if (options?.moveCueId) setTimingError(strings.status.cueConflict)
      return
    }
    apply(next, edit.mode === 'trim-right' ? Math.min(lastFrame, edit.end) : edit.start, { merge: false })
  }

  function handleRetimeCameraKey(shotId: string, keyIndex: number, targetFrame: number) {
    const next = retimeCameraKey(project, shotId, keyIndex, targetFrame)
    if (!next) {
      setTimingError(strings.status.cueConflict)
      return
    }
    selectItem({ kind: 'shot', id: shotId })
    changeTimeline(next, targetFrame)
  }

  function handleAddCameraShotAt(targetFrame: number) {
    if (!map.current) return
    const added = addCameraShotAt(project, targetFrame, frameIndex => map.current?.cameraPose(frameIndex, project))
    if (!added) return
    selectItem({ kind: 'shot', id: added.shotId })
    changeTimeline(added.timeline, targetFrame)
  }

  function handleChangeCameraPreset(shotId: string, preset: CameraPreset) {
    if (!map.current) return
    const next = changeCameraShotPreset(project, shotId, preset, frameIndex => map.current?.cameraPose(frameIndex, project))
    if (!next) return
    selectItem({ kind: 'shot', id: shotId })
    changeTimeline(next)
  }

  function handleDeleteCameraShot(shotId: string) {
    const timeline = routeTimeline(project)
    if (!timeline) return
    changeTimeline({ ...timeline, shots: timeline.shots.filter(shot => shot.id !== shotId) })
    if (selection?.kind === 'shot' && selection.id === shotId) setSelection(undefined)
  }

  function handleAcceptPauseCues(cueFrames: number[]) {
    if (project.preset === 'reveal' || !cueFrames.length) return
    const base = routeTimeline(project) ?? createTimeline(routeLegCount(project), frames)
    const room = maxCues - base.cues.length
    if (room <= 0) return
    const added = cueFrames.slice(0, room).map(frameIndex => ({
      id: crypto.randomUUID(),
      name: 'Pause ' + timecode(frameIndex),
      frame: Math.min(frameIndex, base.end - 1),
      locked: false,
    }))
    changeTimeline({ ...base, cues: [...base.cues, ...added] }, added[0]?.frame)
  }

  function reorderStops(from: number, to: number) {
    const visible = activeStops(project).slice()
    if (from === to || !visible[from] || !visible[to]) return
    const indices = visible.map(city => project.stops.findIndex(stop => stop.id === city.id))
    const [moved] = visible.splice(from, 1)
    visible.splice(to, 0, moved)
    const stops = project.stops.slice()
    indices.forEach((index, slot) => { stops[index] = visible[slot] })
    apply({ ...project, stops }, undefined, { merge: false })
  }

  function setLegPath(from: string, to: string, waypoints?: Coordinate[]) {
    const previous = legWaypoints(project.routePaths, from, to)
    if (JSON.stringify(previous) === JSON.stringify(waypoints)) {
      setSketch(undefined)
      return
    }
    const remaining = project.routePaths.filter(path => path.from !== from || path.to !== to)
    const routePaths = waypoints ? [...remaining, { from, to, waypoints }] : remaining
    apply({ ...project, routePaths }, undefined, { merge: false })
  }

  function drawLegOverview(index: number, waypoints?: Coordinate[]) {
    if (!map.current) return false
    try {
      map.current.draw(time.current, project, imageAssets.assets, index, waypoints)
      return true
    } catch {
      renderer.fail(strings.status.legOverviewError)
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
        setMessage(strings.status.moveFinalArrival)
        return
      }
    }
    playback.pause()
    setPickerIndex(index)
  }

  function chooseCustomStop(name: string, [longitude, latitude]: Coordinate) {
    if (pickerIndex === undefined) return
    chooseCity(createCustomStop(name, longitude, latitude, project.stops[pickerIndex]))
  }

  function chooseCity(city: City) {
    if (pickerIndex === undefined) return
    const stops = [...project.stops]
    const existingIds = new Set(stops.filter((_, index) => index !== pickerIndex).map(stop => stop.id))
    const baseId = city.id.replace(/-\d+$/, '')
    let uniqueId = city.id
    let suffix = 2
    while (existingIds.has(uniqueId)) {
      uniqueId = `${baseId}-${suffix}`
      suffix += 1
    }
    const resolvedCity = uniqueId === city.id ? city : { ...city, id: uniqueId }
    stops[pickerIndex] = resolvedCity
    const preset = stops.length > 2
      ? 'journey'
      : project.preset === 'reveal' && pickerIndex > 0
        ? 'flight'
        : project.preset
    change({ stops, preset })
    setSelection({ kind: 'stop', id: resolvedCity.id })
    setPickerIndex(undefined)
  }

  function loadProjectIntoStudio(next: Project, statusText?: string) {
    artworkImport.reset()
    setSelection(undefined)
    seek(0, frameCount(next) - 1)
    clearTransientState()
    history.reset(next)
    voiceover.clear()
    setRecents(saveRecentProject(next))
    if (statusText) setMessage(statusText)
  }

  async function importProject(file: File) {
    try {
      if (file.size > maxProjectBytes) throw new Error(strings.status.fileTooLarge)
      const imported = parseProject(await file.text())
      loadProjectIntoStudio(imported, strings.status.projectOpened)
    } catch {
      setMessage(strings.status.openFailed)
    }
  }

  function exportProject() {
    const file = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
    const url = downloadFile(file, fileStem(project) + '.route.json')
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    setRecents(saveRecentProject(project))
    setMessage(strings.status.projectSaved)
  }

  const canExport = ready && !busy && !sketch && !artworkImport.loading && imageAssets.ready && !cameraPreview

  function startExport(kind: ExportKind) {
    if (kind === 'pack' && project.editorial.requireSourceInPack) {
      const hasSource = project.overlays.some(o => o.kind === 'source' && o.text.trim())
        || project.zones.some(z => z.source.trim())
        || Boolean(project.editorial.disclaimer.trim())
      if (!hasSource) {
        setMessage('Add a Source credit overlay, zone source, or editorial disclaimer before exporting the CapCut pack.')
        return
      }
    }
    void exporter.exportVideo(kind, {
      map, overlay, project, assets: imageAssets.assets, canExport,
      onStart: playback.pause, onMessage: msg => {
        setMessage(msg)
        if (msg) setExportOpen(false)
      },
    })
  }

  async function handleGeoFile(file: File) {
    try {
      const result = importGeoData(file.name, await file.text(), project, time.current)
      apply(result.project, time.current, { merge: false })
      setMessage(result.summary)
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not import that geographic file.')
    }
  }

  function handleArtwork(file: File, target?: Parameters<typeof artworkImport.importArtwork>[1]) {
    void artworkImport.importArtwork(file, target, {
      projectRef, time, onPause: playback.pause,
      onApply: (next, at) => apply(next, at, { merge: false }),
      onSelectImage: id => selectItem({ kind: 'image', id }),
    })
  }

  function startTextTool() {
    if (!ready) return
    cancelCameraPreview()
    setSketch({ id: crypto.randomUUID(), name: '', kind: 'annotation' })
  }

  function startMotionTool() {
    if (!ready || !map.current) return
    cancelCameraPreview()
    setSketch({ id: crypto.randomUUID(), name: 'Moving illustration', kind: 'path' })
  }

  function startArrowTool() {
    if (!ready || !map.current) return
    cancelCameraPreview()
    setSketch({ id: 'arrow-' + crypto.randomUUID(), name: 'Advance axis', kind: 'arrow' })
  }

  function startStrikeTool() {
    if (!ready || !map.current) return
    cancelCameraPreview()
    setSketch({ id: 'strike-' + crypto.randomUUID(), name: 'Reported strike', kind: 'strike' })
  }

  function addNewsOverlay(kind: OverlayKind) {
    if (project.overlays.length >= maxNewsOverlays) return
    const at = Math.min(time.current, lastFrame)
    const next = createDefaultOverlay(kind, at, frames)
    selectItem({ kind: 'overlay', id: next.id })
    apply({ ...project, overlays: [...project.overlays, next] }, at, { merge: false })
  }

  function startZoneTool() {
    if (!ready || !map.current) return
    cancelCameraPreview()
    setSketch({ id: 'zone-' + crypto.randomUUID(), name: 'Control zone', kind: 'zone' })
  }

  function startRangeTool() {
    if (!ready || !map.current) return
    cancelCameraPreview()
    setSketch({ id: 'range-' + crypto.randomUUID(), name: 'Threat radius', kind: 'range' })
  }

  function startUnitTool() {
    if (!ready || !map.current) return
    cancelCameraPreview()
    setSketch({ id: 'unit-' + crypto.randomUUID(), name: 'Unit', kind: 'unit' })
  }

  function startAreaTool() {
    if (!ready || project.view !== 'globe' || !map.current?.pickGround) return
    cancelCameraPreview()
    setSketch({ id: 'custom-' + crypto.randomUUID(), name: 'Custom area' })
  }

  function toggleGuides() {
    const order: GuideMode[] = ['none', 'safe', 'crop916', 'all']
    setGuideMode(current => order[(order.indexOf(current) + 1) % order.length])
  }

  function toggleFreeCamera() {
    if (freeCameraPose) {
      setFreeCameraPose(undefined)
      return
    }
    if (!ready || busy || project.preset === 'reveal' || !map.current) return
    playback.pause()
    setCameraPreview(undefined)
    setSketch(undefined)
    const pose = map.current.cameraPose(position, project)
    setFreeCameraPose(clampCameraPose(pose))
  }

  function commitFreeCamera() {
    if (!freeCameraPose || !map.current) return
    const result = setCameraKeyFromPose(project, position, freeCameraPose, frameIndex => map.current?.cameraPose(frameIndex, project))
    setFreeCameraPose(undefined)
    if (!result) {
      setTimingError(strings.status.cueConflict)
      return
    }
    selectItem({ kind: 'shot', id: result.shotId })
    changeTimeline(result.timeline, position)
  }

  function handleCanvasMove(handle: CanvasHandle, nextCoord: Coordinate | undefined, deltaPct: { dx: number, dy: number }) {
    const next = applyCanvasMove(project, handle, nextCoord, deltaPct)
    if (next) apply(next, position, { merge: false })
  }

  function startPlaceTool() {
    if (activeStops(project).length < maxStops) {
      openStopPicker(project.preset === 'reveal' ? 1 : project.stops.length)
    } else {
      openStopPicker(0)
    }
  }

  return (
    <main className="studio studio-v2">
      <header className="topbar">
        <div className="brand"><img className="brand-icon" src={assetUrl('route-studio-logo.png')} alt="" width={28} height={28} /> {strings.appName}</div>
        <div className="studio-project">
          <h1 title={projectName(project)}>{projectName(project)}</h1>
          <span>{presets[project.preset].label} <i /> {localSaved ? strings.status.savedLocally : strings.status.storageUnavailable}</span>
        </div>

        <div className="topbar-controls">
          <div className="topbar-history" role="group" aria-label="History">
            <button type="button" className="icon-button" title={strings.topbar.undo} aria-label={strings.topbar.undo}
              disabled={!history.canUndo || busy || Boolean(sketch)} onClick={undo}><Undo2 size={15} /></button>
            <button type="button" className="icon-button" title={strings.topbar.redo} aria-label={strings.topbar.redo}
              disabled={!history.canRedo || busy || Boolean(sketch)} onClick={redo}><Redo2 size={15} /></button>
          </div>

          <div className="topbar-view" role="group" aria-label="Map view">
            {(Object.keys(mapViews) as Project['view'][]).map(view => {
              const Icon = view === 'globe' ? Globe2 : MapIcon
              return (
                <button key={view} type="button" className="topbar-pill" disabled={busy || Boolean(sketch)}
                  aria-pressed={project.view === view} onClick={() => { if (view !== project.view) change({ view }) }}>
                  <Icon size={14} /><span>{mapViews[view]}</span>
                </button>
              )
            })}
          </div>

          <MapStylePicker style={project.mapStyle} view={project.view} disabled={busy || Boolean(sketch)}
            onChange={mapStyle => apply({ ...project, mapStyle })} />

          <select className="preview-format" aria-label="Aspect ratio" title={width + ' × ' + height}
            disabled={busy || Boolean(sketch)} value={project.format}
            onChange={event => change({ format: event.target.value as Format })}>
            {Object.entries(formats).map(([id, format]) => <option value={id} key={id}>{format.label} · {format.name}</option>)}
          </select>

          <div className="project-actions">
            <button type="button" className="secondary-button topbar-new-btn" aria-label={strings.topbar.newProjectTitle} title={strings.topbar.newProjectTitle}
              disabled={busy || Boolean(sketch)} onClick={() => { setRecents(loadRecentProjects()); setShowStart(true) }}>
              <Plus size={14} /><span>{strings.topbar.newProject}</span>
            </button>
            <button type="button" className="icon-button" aria-label={strings.topbar.openTitle} title={strings.topbar.openTitle}
              disabled={busy || Boolean(sketch)} onClick={() => openFile.current?.click()}><FolderOpen size={15} /></button>
            <button type="button" className="icon-button" aria-label={strings.topbar.saveTitle} title={strings.topbar.saveTitle}
              disabled={busy || Boolean(sketch)} onClick={exportProject}><Save size={15} /></button>

            <button type="button" className="export-button" disabled={!canExport && !busy}
              aria-expanded={exportOpen} aria-haspopup="dialog"
              onClick={() => setExportOpen(true)}>
              <ArrowDownToLine size={15} />
              <span>{busy ? strings.topbar.rendering + ' ' + Math.floor(exporter.progress * 100) + '%' : strings.topbar.export}</span>
            </button>
          </div>

          <input ref={openFile} hidden type="file" accept=".json,application/json" aria-label="Open project file" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file && !busy) void importProject(file)
          }} />
          <input ref={imageFile} hidden type="file" accept=".png,.jpg,.jpeg,.webp" aria-label="Import image overlay" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file && !busy) handleArtwork(file)
          }} />
          <input ref={voiceoverFile} hidden type="file" accept="audio/*,.wav,.mp3,.m4a" aria-label="Local voiceover file" onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file && !busy) {
              seek(time.current)
              selectItem({ kind: 'voiceover', id: 'voiceover' })
              void voiceover.open(file)
            }
          }} />
          <input ref={geoFile} hidden type="file" accept=".geojson,.json,.kml,.csv" aria-label="Import GeoJSON, KML, or CSV" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file && !busy) void handleGeoFile(file)
          }} />
        </div>
      </header>

      <section className="workspace" ref={layout.workspace} style={layout.style} aria-label="Map animation project">
        <div className="editor" ref={layout.editor}
          data-left-collapsed={layout.leftCollapsed}
          data-right-collapsed={layout.rightCollapsed}
          data-preview-focus={layout.focused}>
          <LayersPanel project={project} busy={busy || Boolean(sketch)} ready={ready} selection={selection}
            narrationName={voiceover.narration?.name}
            order={{
              onMove: reorderStops, onUndo: undo, onRedo: redo,
              canUndo: Boolean(history.previous && history.previous.stops !== project.stops),
              canRedo: Boolean(history.next && history.next.stops !== project.stops),
            }}
            onSelect={selectItem}
            onPickStop={openStopPicker}
            onRemoveStop={index => change({ stops: project.stops.filter((_, i) => i !== index) })}
            onAddCountry={() => selectItem({ kind: 'country', id: '' })}
            onAddArea={() => selectItem({ kind: 'area', id: '' })}
            onAddText={startTextTool}
            onAddImage={() => imageFile.current?.click()}
            onAddMotion={startMotionTool}
            onAddArrow={startArrowTool}
            onAddStrike={startStrikeTool}
            onAddOverlay={() => selectItem({ kind: 'overlay', id: project.overlays[0]?.id ?? 'new' })}
            onAddZone={startZoneTool}
            onAddRange={startRangeTool}
            onAddUnit={startUnitTool}
            onImportGeo={() => geoFile.current?.click()}
            onImportVoiceover={() => voiceoverFile.current?.click()} />

          <WorkspaceDivider side="left" controls="project-panel" {...layout.controls('left')} />

          <section className="preview" id="preview-panel" aria-label="Animation preview">
            <CanvasToolbar ready={ready} busy={busy} isGlobe={project.view === 'globe'}
              canOrbit={project.preset !== 'reveal'} cameraOrbitMode={Boolean(freeCameraPose)} guideMode={guideMode}
              sketch={sketch}
              leftCollapsed={layout.leftCollapsed} rightCollapsed={layout.rightCollapsed}
              statusLabel={freeCameraPose ? 'Camera view' : cameraPreview ? 'Camera preview' : undefined}
              onSelectTool={() => { setSketch(undefined); setFreeCameraPose(undefined) }}
              onAddPlace={startPlaceTool}
              onAddText={startTextTool}
              onAddMotion={startMotionTool}
              onAddArrow={startArrowTool}
              onAddStrike={startStrikeTool}
              onAddArea={startAreaTool}
              onAddImage={() => imageFile.current?.click()}
              onToggleCameraOrbit={toggleFreeCamera}
              onToggleGuides={toggleGuides}
              onToggleLeft={layout.toggleLeft}
              onToggleRight={layout.toggleRight}
              onResetLayout={layout.reset}
              onOpenHelp={() => setShowShortcuts(true)} />

            <div className="viewport" ref={frame}>
              <div className="stage" ref={stage} style={{ width, height, transform: 'translate(-50%, -50%) scale(' + scale + ')' }}>
                <div className="globe" ref={host} />
                <canvas className="overlay" ref={overlay} width={width} height={height} />
                {!sketch && ready && !busy && map.current && (
                  <CanvasOverlay
                    project={previewProject}
                    position={position}
                    width={width}
                    height={height}
                    selection={selection}
                    guideMode={guideMode}
                    freeCameraPose={freeCameraPose}
                    images={imageAssets.assets}
                    projectGround={(lon, lat) => map.current?.projectGround(lon, lat)}
                    pickGround={(x, y) => map.current?.pickGround?.(x, y)}
                    onSelect={next => selectItem(next)}
                    onCanvasMove={handleCanvasMove}
                    onApplyProject={(next, nextSelection) => {
                      if (nextSelection) selectItem(nextSelection)
                      apply(next, position, { merge: false })
                    }}
                    onDelete={deleteSelected}
                    onChangeFreeCamera={setFreeCameraPose}
                    onCommitCameraPose={commitFreeCamera}
                    onCancelFreeCamera={() => setFreeCameraPose(undefined)}
                  />
                )}
              </div>
              {!ready && <div className="loading" role="status">{mapError || strings.status.loadingMap}</div>}
              {busy && <div className="loading" role="status">
                {exporter.exportKind === 'pack' ? strings.status.buildingPack : strings.status.renderingVideo} · {Math.floor(exporter.progress * 100)}%
              </div>}
            </div>

            {sketch && stage.current && (
              <RegionSketch stage={stage.current} width={width} height={height} scale={scale}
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
                onSave={saveDrawing} onCancel={() => setSketch(undefined)} />
            )}
          </section>

          <WorkspaceDivider side="right" controls="settings-panel" {...layout.controls('right')} />

          <InspectorPanel project={project} ready={ready} busy={busy || Boolean(sketch)} selection={selection}
            position={position} playing={playing} routeKey={routeKey} timingError={timingError}
            canUndo={history.canUndo} canRedo={history.canRedo} cameraPreview={cameraPreview}
            voiceover={voiceover} voiceoverStart={voiceoverStart}
            pinArtwork={{
              import: (id, file) => handleArtwork(file, { kind: 'pin', id }),
              importing: artworkImport.loading,
              pinId: artworkImport.target?.kind === 'pin' ? artworkImport.target.id : undefined,
              error: artworkImport.target?.kind === 'pin' ? artworkImport.error : '',
              failed: imageAssets.failed,
            }}
            artworkLoading={artworkImport.loading}
            artworkError={artworkImport.target?.kind === 'pin' ? '' : artworkImport.error}
            imageAssetsError={imageAssets.error}
            getPose={frameIndex => map.current?.cameraPose(frameIndex, project)}
            onSelect={selectItem}
            onChange={(next, previewTime) => { artworkImport.clearError(); change(next, previewTime) }}
            onPickStop={openStopPicker}
            onLegPath={openLegPath}
            onResetLegPath={setLegPath}
            onTimelineChange={changeTimeline}
            onUndo={undo}
            onRedo={redo}
            onSeek={seek}
            onTogglePlay={playback.toggle}
            onPreviewEffect={start => {
              setCameraPreview(undefined)
              seek(Math.max(0, start - Math.round(fps / 5)))
              playback.play()
            }}
            onPreviewCamera={previewCamera}
            onCancelCameraPreview={cancelCameraPreview}
            onDraw={request => {
              if (!map.current?.pickGround) return
              cancelCameraPreview()
              setSketch(request)
            }}
            onImportVoiceover={() => voiceoverFile.current?.click()}
            onImportImage={file => handleArtwork(file)}
            onImportMotionArtwork={(id, file) => handleArtwork(file, { kind: 'illustration', id })}
            onAddNewsOverlay={addNewsOverlay}
            brandKits={brandKits}
            onApplyBrandKit={(kit: BrandKit) => {
              apply(applyBrandKit(project, kit), time.current, { merge: false })
              setMessage(`Applied "${kit.name}".`)
            }}
            onSaveBrandKit={name => {
              setBrandKits(saveBrandKit(name, project))
              setMessage(`Saved channel look "${name.trim()}".`)
            }}
            onDeleteBrandKit={id => setBrandKits(deleteBrandKit(id))} />
        </div>

        {message && <p className="status export-status" role="status">{message} {exporter.download && <a href={exporter.download.url} download={exporter.download.name}>{strings.status.downloadAgain}</a>}</p>}

        <WorkspaceDivider side="height" controls="preview-panel timeline-panel" {...layout.controls('height')} />

        <div className="timeline-dock" id="timeline-panel" inert={Boolean(sketch)}>
          <TimelineOverview project={previewProject} position={position} playing={playing}
            narration={voiceover.narration} voiceoverStart={voiceoverStart} ready={ready && !busy} busy={busy}
            selection={selection}
            onSeek={seek}
            onTogglePlay={playback.toggle}
            onSelect={selectItem}
            onImportVoiceover={() => voiceoverFile.current?.click()}
            onAddCue={addCue}
            onMoveCue={(cue, at) => {
              const timeline = routeTimeline(project)
              if (!timeline || cue.frame === at) return
              selectItem({ kind: 'cue', id: cue.id })
              changeTimeline({ ...timeline, cues: timeline.cues.map(item => item.id === cue.id ? { ...item, frame: at } : item) }, at)
            }}
            onAddEffect={() => selectItem({ kind: 'country', id: '' })}
            onAddImage={() => imageFile.current?.click()}
            onAddMotion={startMotionTool}
            onAddText={startTextTool}
            onAddNews={() => selectItem({
              kind: project.zones.length ? 'zone'
                : project.rangeRings.length ? 'range'
                : project.units.length ? 'unit'
                : project.arrows.length ? 'arrow'
                : project.strikes.length ? 'strike'
                : 'overlay',
              id: project.zones[0]?.id ?? project.rangeRings[0]?.id ?? project.units[0]?.id
                ?? project.arrows[0]?.id ?? project.strikes[0]?.id ?? project.overlays[0]?.id ?? 'new',
            })}
            onEditClip={handleEditClip}
            onRetimeCameraKey={handleRetimeCameraKey}
            onAddCameraShotAt={handleAddCameraShotAt}
            onChangeCameraPreset={handleChangeCameraPreset}
            onDeleteCameraShot={handleDeleteCameraShot}
            onAcceptPauseCues={handleAcceptPauseCues} />
        </div>
      </section>

      {pickerIndex !== undefined && (
        <CityPicker title={pickerIndex === project.stops.length ? strings.picker.addStop : strings.picker.chooseStop}
          current={project.stops[pickerIndex]}
          unavailable={new Set([project.stops[pickerIndex - 1], project.stops[pickerIndex + 1]]
            .filter((city): city is City => Boolean(city))
            .map(city => city.id.replace(/-\d+$/, '')))}
          onSelect={chooseCity} onClose={() => setPickerIndex(undefined)} onCustom={chooseCustomStop}
          picking={sketch?.kind === 'stop'} mapReady={ready && Boolean(map.current?.pickGround)}
          onPickMap={name => {
            cancelCameraPreview()
            setSketch({ id: 'route-stop', kind: 'stop', name: name.trim() || strings.picker.customStop })
          }} />
      )}

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} onStartTour={() => setShowTour(true)} />}

      {exportOpen && (
        <ExportDialog
          project={project}
          busy={busy}
          progress={exporter.progress}
          canExport={canExport}
          exportKind={exporter.exportKind}
          onClose={() => setExportOpen(false)}
          onChangeFormat={format => change({ format })}
          onStartExport={startExport}
          onCancelExport={exporter.cancelExport}
          onSaveFile={exportProject}
          onSaveTemplate={name => {
            setCustomTemplates(saveCustomTemplate(name, project))
            setMessage(`Saved template "${name.trim() || projectName(project)}".`)
          }}
        />
      )}

      {showTour && !showStart && <CoachTour onClose={() => setShowTour(false)} />}

      {showStart && (
        <StartScreen
          recents={recents}
          customTemplates={customTemplates}
          onClose={() => setShowStart(false)}
          onOpenFile={() => { setShowStart(false); openFile.current?.click() }}
          onOpenRecent={(entry: RecentProject) => {
            saveRecentProject(project)
            setShowStart(false)
            loadProjectIntoStudio(entry.project, strings.status.projectOpened)
          }}
          onDuplicateRecent={(entry: RecentProject) => {
            saveRecentProject(project)
            setShowStart(false)
            loadProjectIntoStudio(entry.project, 'Project duplicated.')
          }}
          onDeleteRecent={id => setRecents(removeRecentProject(id))}
          onOpenCustomTemplate={(entry: CustomTemplate) => {
            saveRecentProject(project)
            setShowStart(false)
            loadProjectIntoStudio(entry.project, `Loaded template "${entry.name}".`)
          }}
          onDeleteCustomTemplate={id => setCustomTemplates(deleteCustomTemplate(id))}
          onCreateProject={(next, voFile) => {
            saveRecentProject(project)
            setShowStart(false)
            loadProjectIntoStudio(next)
            if (voFile) {
              selectItem({ kind: 'voiceover', id: 'voiceover' })
              void voiceover.open(voFile)
            }
          }}
        />
      )}
    </main>
  )
}
