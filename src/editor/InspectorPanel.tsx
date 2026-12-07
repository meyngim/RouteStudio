import { useState } from 'react'
import { ArrowLeft, AudioLines, Crosshair, Flag, Globe2, Hexagon, Image, Layers3, MapPin, MoveUpRight, Navigation, PanelBottom, Plane, Plus, Radar, Route, Shield, SlidersHorizontal, Trash2, Type, Video } from 'lucide-react'
import type { CameraPose, CameraShot } from '../cameraTrack'
import { resolveTrigger } from '../effects'
import type { AttackArrow, NewsOverlay, OverlayKind, StrikeMarker } from '../newsLayers'
import type { ControlZone, RangeRing, UnitSymbol } from '../newsPack2'
import { legWaypoints } from '../routePaths'
import {
  activeStops, durationLimits, formats, fps, geographicLayers, labelLimit, presets, routeColors, stopZoomLevels,
  type Preset, type Project,
} from '../project'
import { automaticTravelLeadIn, createTimeline, frameCount, routeLegCount, routeTimeline, timecode, type Timeline } from '../timeline'
import type { Annotation } from '../annotations'
import type { Illustration } from '../illustrations'
import type { ImageLayer } from '../layers'
import { Annotations } from './Annotations'
import { CameraControls } from './CameraControls'
import { CameraPresetEditor, type CameraPreview } from './CameraPresets'
import { CityFlag } from './CityPicker'
import { Illustrations } from './Illustrations'
import { ImageLayers } from './ImageLayers'
import { MapControls } from './MapControls'
import { CountryEffectsControl, PinEffectsControl, type PinArtworkControls } from './MapEffects'
import { NarrationPanel, type useNarration } from './Narration'
import { AttackArrowEditor, NewsOverlayEditor, StrikeMarkerEditor } from './NewsLayerEditors'
import { ControlZoneEditor, RangeRingEditor, UnitSymbolEditor } from './NewsPack2Editors'
import { RaisedLandControl } from './RaisedLand'
import type { SketchRequest } from './RegionSketch'
import { RouteStyleEditor } from './RouteStyle'
import { TimeField, TimelineEditor } from './Timeline'
import type { Selection } from './state/selection'
import type { BrandKit } from './state/brandKits'
import { InspectorSection, SegmentedControl } from './ui/Primitives'

const presetIcons = { flight: Plane, reveal: Globe2, journey: Route }

function selectionHeading(selection: Selection, project: Project): { title: string, icon: React.ReactNode } {
  if (!selection) return { title: 'Scene', icon: <SlidersHorizontal size={15} /> }
  const stops = activeStops(project)
  switch (selection.kind) {
    case 'stop': {
      const stop = stops.find(item => item.id === selection.id)
      return { title: stop?.name ?? 'Place', icon: <MapPin size={15} /> }
    }
    case 'leg': {
      const index = Number(selection.id)
      const from = stops[index]
      const to = stops[index + 1]
      return { title: from && to ? `${from.name} → ${to.name}` : 'Route leg', icon: <Route size={15} /> }
    }
    case 'route':
    case 'cue':
      return { title: 'Route timing & cues', icon: <Route size={15} /> }
    case 'shot':
      return { title: 'Camera move', icon: <Video size={15} /> }
    case 'country':
      return { title: 'Country effect', icon: <Flag size={15} /> }
    case 'area':
      return { title: 'Raised land', icon: <Layers3 size={15} /> }
    case 'pin':
      return { title: 'Stop pin', icon: <MapPin size={15} /> }
    case 'annotation':
      return { title: 'Map text', icon: <Type size={15} /> }
    case 'image':
      return { title: 'Image overlay', icon: <Image size={15} /> }
    case 'motion':
      return { title: 'Moving symbol', icon: <Navigation size={15} /> }
    case 'arrow':
      return { title: 'Advance arrow', icon: <MoveUpRight size={15} /> }
    case 'strike':
      return { title: 'Strike marker', icon: <Crosshair size={15} /> }
    case 'overlay':
      return { title: 'Broadcast overlay', icon: <PanelBottom size={15} /> }
    case 'zone':
      return { title: 'Control zone', icon: <Hexagon size={15} /> }
    case 'range':
      return { title: 'Range ring', icon: <Radar size={15} /> }
    case 'unit':
      return { title: 'Unit symbol', icon: <Shield size={15} /> }
    case 'voiceover':
      return { title: 'Voiceover', icon: <AudioLines size={15} /> }
  }
}

export function InspectorPanel({
  project, ready, busy, selection, position, playing, routeKey, timingError,
  canUndo, canRedo, cameraPreview, voiceover, voiceoverStart,
  pinArtwork, artworkLoading, artworkError, imageAssetsError,
  getPose, onSelect, onChange, onPickStop, onLegPath, onResetLegPath,
  onTimelineChange, onUndo, onRedo, onSeek, onTogglePlay, onPreviewEffect, onPreviewCamera,
  onCancelCameraPreview, onDraw, onImportVoiceover, onImportImage, onImportMotionArtwork, onAddNewsOverlay,
  brandKits, onApplyBrandKit, onSaveBrandKit, onDeleteBrandKit,
}: {
  project: Project
  ready: boolean
  busy: boolean
  selection: Selection
  position: number
  playing: boolean
  routeKey: string
  timingError: string
  canUndo: boolean
  canRedo: boolean
  cameraPreview?: CameraPreview
  voiceover: ReturnType<typeof useNarration>
  voiceoverStart: number
  pinArtwork: PinArtworkControls
  artworkLoading: boolean
  artworkError: string
  imageAssetsError: string
  brandKits: BrandKit[]
  getPose: (frame: number) => CameraPose | undefined
  onSelect: (next: Selection) => void
  onChange: (next: Partial<Project>, previewTime?: number) => void
  onPickStop: (index: number) => void
  onLegPath: (index: number) => void
  onResetLegPath: (from: string, to: string) => void
  onTimelineChange: (timeline: Timeline | null, previewFrame?: number) => void
  onUndo: () => void
  onRedo: () => void
  onSeek: (frame: number) => void
  onTogglePlay: () => void
  onPreviewEffect: (start: number) => void
  onPreviewCamera: (preview: CameraPreview) => void
  onCancelCameraPreview: () => void
  onDraw: (request: SketchRequest) => void
  onImportVoiceover: () => void
  onImportImage: (file: File) => void
  onImportMotionArtwork: (id: string, file: File) => void
  onAddNewsOverlay: (kind: OverlayKind) => void
  onApplyBrandKit: (kit: BrandKit) => void
  onSaveBrandKit: (name: string) => void
  onDeleteBrandKit: (id: string) => void
}) {
  const [kitName, setKitName] = useState('')
  const stops = activeStops(project)
  const timeline = routeTimeline(project)
  const frames = frameCount(project)
  const { width, height } = formats[project.format]
  const heading = selectionHeading(selection, project)

  const presetOptions = (Object.keys(presets) as Preset[]).map(key => {
    const Icon = presetIcons[key]
    return { value: key, label: presets[key].label, icon: <Icon size={14} /> }
  })

  function renderBody() {
    if (!selection) {
      return (
        <>
          <InspectorSection title="Animation">
            <SegmentedControl label="Animation preset" value={project.preset} options={presetOptions}
              onChange={preset => onChange({ preset })} />
            <p className="setting-description">{presets[project.preset].description}</p>
            {project.preset === 'reveal' ? (
              <div className="setting-row">
                <label htmlFor="clip-length">Duration</label>
                <select id="clip-length" value={project.duration}
                  onChange={event => onChange({ duration: Number(event.target.value) })}>
                  {Array.from({ length: durationLimits.max - durationLimits.min + 1 }, (_, index) => index + durationLimits.min)
                    .map(time => <option key={time} value={time}>{time} sec</option>)}
                </select>
              </div>
            ) : (
              <div className="setting-row">
                <span>Clip length</span>
                <output>{timecode(frames)}</output>
              </div>
            )}
            <div className="specs">{width} × {height} <span>·</span> {fps} fps</div>
          </InspectorSection>

          <InspectorSection title="Map labels & look">
            <div role="group" className="geographic-layers" aria-label="Geographic layers">
              {(Object.keys(geographicLayers) as (keyof typeof geographicLayers)[]).map(layer => (
                <label key={layer}>
                  <input type="checkbox" checked={project.geography[layer]}
                    onChange={event => onChange({ geography: { ...project.geography, [layer]: event.target.checked } })} />
                  {geographicLayers[layer]}
                </label>
              ))}
              <label>
                <input type="checkbox" checked={project.flags}
                  onChange={event => onChange({ flags: event.target.checked })} />
                Flags
              </label>
              <label>
                <input type="checkbox" checked={project.highlights}
                  onChange={event => onChange({ highlights: event.target.checked })} />
                Auto land highlights
              </label>
            </div>
            {project.preset !== 'reveal' && (
              <div className="color-options">
                <span>Route color</span>
                <div role="group" aria-label="Route color">
                  {(Object.keys(routeColors) as Project['routeColor'][]).map(id => (
                    <button type="button" key={id} title={routeColors[id].name} aria-label={routeColors[id].name}
                      aria-pressed={project.routeColor === id}
                      onClick={() => onChange({
                        routeColor: id,
                        routeStyles: project.routeStyles.global
                          ? { ...project.routeStyles, global: { ...project.routeStyles.global, color: routeColors[id].value } }
                          : project.routeStyles,
                      }, frames / fps * 0.53)}>
                      <i style={{ backgroundColor: routeColors[id].value }} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </InspectorSection>

          <InspectorSection title="Channel look (Brand kits)" advanced>
            <div className="brand-kit-list">
              {brandKits.map(kit => (
                <div key={kit.id} className="brand-kit-row">
                  <button type="button" className="secondary-button brand-kit-apply" onClick={() => onApplyBrandKit(kit)}>
                    <span className="brand-kit-swatches">
                      <i style={{ backgroundColor: kit.mapStyle.water }} />
                      <i style={{ backgroundColor: kit.mapStyle.land }} />
                      <i style={{ backgroundColor: kit.accentColor }} />
                    </span>
                    <span>{kit.name}</span>
                  </button>
                  {!kit.builtin && (
                    <button type="button" className="icon-button" aria-label={'Delete ' + kit.name}
                      onClick={() => onDeleteBrandKit(kit.id)}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <form className="brand-kit-save" onSubmit={event => {
              event.preventDefault()
              if (!kitName.trim()) return
              onSaveBrandKit(kitName)
              setKitName('')
            }}>
              <input type="text" maxLength={48} placeholder="New look name…" value={kitName}
                onChange={event => setKitName(event.target.value)} />
              <button type="submit" className="secondary-button" disabled={!kitName.trim()}>
                <Plus size={13} /> Save look
              </button>
            </form>
          </InspectorSection>

          <InspectorSection title="Editorial &amp; attribution" advanced>
            <label className="effect-checkbox">
              <input type="checkbox" checked={project.editorial.neutralDefaults}
                onChange={event => onChange({ editorial: { ...project.editorial, neutralDefaults: event.target.checked } })} />
              Use neutral colors on import
            </label>
            <label className="effect-checkbox">
              <input type="checkbox" checked={project.editorial.requireSourceInPack}
                onChange={event => onChange({ editorial: { ...project.editorial, requireSourceInPack: event.target.checked } })} />
              Require source attribution before CapCut export
            </label>
            <label className="effect-field">Editorial disclaimer
              <input key={project.editorial.disclaimer} maxLength={240} placeholder="Optional map disclaimer for CapCut pack"
                defaultValue={project.editorial.disclaimer}
                onBlur={event => {
                  const disclaimer = event.target.value.trim()
                  if (disclaimer !== project.editorial.disclaimer) {
                    onChange({ editorial: { ...project.editorial, disclaimer } })
                  }
                }}
                onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
          </InspectorSection>

          <InspectorSection title="Advanced: camera, labels & route" advanced>
            <CameraControls project={project} onChange={onChange} />
            <MapControls project={project} onChange={onChange} onlyOverrides />
            {project.preset !== 'reveal' && (
              <div className="control-section">
                <RouteStyleEditor project={project} onChange={onChange} />
              </div>
            )}
          </InspectorSection>
        </>
      )
    }

    if (selection.kind === 'stop') {
      const visibleIndex = stops.findIndex(stop => stop.id === selection.id)
      const city = stops[visibleIndex]
      if (!city) return <p className="setting-description">Select a stop from Layers.</p>
      const actual = project.preset === 'flight' && visibleIndex === 1 ? project.stops.length - 1 : visibleIndex
      const arrivalFrame = project.preset === 'reveal' ? frames - 1
        : resolveTrigger(project, { kind: 'arrival', id: city.id }) ?? 0

      return (
        <div className="control-section">
          <div className="stop">
            <button type="button" className="stop-picker" aria-label={'Change ' + city.name} onClick={() => onPickStop(actual)}>
              <span className="stop-flag"><CityFlag city={city} /></span>
              <span className="stop-name">
                <strong>{city.name}</strong>
                <small>{city.custom ? city.latitude.toFixed(4) + '°, ' + city.longitude.toFixed(4) + '°' : city.country} · Click to change</small>
              </span>
            </button>
          </div>
          <label className="label-editor">
            Callout text
            <input type="text" maxLength={labelLimit} placeholder={city.name}
              value={Object.hasOwn(project.labels, city.id) ? project.labels[city.id] : ''}
              onFocus={() => onChange({}, arrivalFrame / fps)}
              onChange={event => onChange({ labels: { ...project.labels, [city.id]: event.target.value } }, arrivalFrame / fps)} />
          </label>
          <label className="stop-zoom">
            Camera zoom
            <select aria-label={city.name + ' camera zoom'} value={Object.hasOwn(project.stopZoom, city.id) ? project.stopZoom[city.id] : 100}
              onChange={event => {
                const zoom = Number(event.target.value)
                const stopZoom = { ...project.stopZoom, [city.id]: zoom }
                if (zoom === 100) delete stopZoom[city.id]
                onChange({ stopZoom }, arrivalFrame / fps)
              }}>
              {stopZoomLevels.map(zoom => <option key={zoom} value={zoom}>{zoom}%</option>)}
            </select>
          </label>
          <PinEffectsControl key={city.id} stopId={city.id} defaultOpen
            artwork={pinArtwork} project={project} ready={ready} onChange={onChange} onPreview={onPreviewEffect} />
        </div>
      )
    }

    if (selection.kind === 'leg') {
      const index = Number(selection.id)
      const from = stops[index]
      const to = stops[index + 1]
      if (!from || !to) return <p className="setting-description">Select a route leg from Layers or the timeline.</p>
      const effective = timeline ?? createTimeline(routeLegCount(project), frames)
      const current = effective.legs[index]
      const arrival = timeline ? current?.arrival ?? 0 : resolveTrigger(project, { kind: 'arrival', id: to.id }) ?? 0
      const departure = timeline ? current?.departure ?? 0 : (index ? resolveTrigger(project, { kind: 'arrival', id: from.id }) ?? 0
        : Math.floor(frames * automaticTravelLeadIn) + 1)
      const waypoints = legWaypoints(project.routePaths, from.id, to.id)

      return (
        <div className="control-section">
          {current && (
            <div className="quick-leg-fields">
              <TimeField label="Travel duration" value={arrival - departure} min={1}
                max={arrival - (effective.legs[index - 1]?.arrival ?? 0)}
                onCommit={duration => onTimelineChange({
                  ...effective,
                  legs: effective.legs.map((leg, at) => at === index ? { ...leg, departure: arrival - duration } : leg),
                })} />
              <small className="setting-description">Arrival stays at {timecode(arrival)}. {timeline ? '' : 'Editing converts to custom timing.'}</small>
            </div>
          )}
          <div className="inspector-row-actions">
            <button type="button" className="secondary-button" disabled={!ready} onClick={() => onLegPath(index)}>
              {waypoints ? `Edit path · ${waypoints.length} ${waypoints.length === 1 ? 'waypoint' : 'waypoints'}` : 'Edit custom path / import GPX'}
            </button>
            {waypoints && (
              <button type="button" className="secondary-button" onClick={() => onResetLegPath(from.id, to.id)}>
                Reset path
              </button>
            )}
          </div>
          <RouteStyleEditor key={'leg:' + index} initialIndex={index} defaultOpen project={project} onChange={onChange} />
        </div>
      )
    }

    if (selection.kind === 'route' || selection.kind === 'cue') {
      return (
        <div className="control-section">
          {project.preset === 'reveal' ? (
            <p className="setting-description">Set the reveal duration under Scene settings.</p>
          ) : (
            <TimelineEditor key={'timeline:' + routeKey} project={project} busy={busy}
              onSeek={onSeek} onChange={onTimelineChange} onUndo={onUndo} onRedo={onRedo}
              canUndo={canUndo} canRedo={canRedo} timingError={timingError} />
          )}
        </div>
      )
    }

    if (selection.kind === 'shot') {
      return (
        <div className="control-section">
          <CameraPresetEditor key={'camera:' + routeKey} project={project} ready={ready} busy={busy} position={position}
            previewing={Boolean(cameraPreview)} getPose={getPose}
            onPreview={onPreviewCamera} onCancel={onCancelCameraPreview} onSeek={onSeek}
            onChange={(shots: CameraShot[], frameIndex: number) => {
              const base = project.timeline ?? createTimeline(routeLegCount(project), frames)
              onTimelineChange({ ...base, shots }, frameIndex)
            }} />
        </div>
      )
    }

    if (selection.kind === 'country') {
      return (
        <div className="control-section">
          <CountryEffectsControl key={'country:' + selection.id} initialCode={selection.id || undefined} defaultOpen
            project={project} ready={ready} onChange={onChange} onPreview={onPreviewEffect} />
        </div>
      )
    }

    if (selection.kind === 'area') {
      return (
        <div className="control-section">
          <RaisedLandControl key={'area:' + selection.id} initialArea={selection.id || undefined} defaultOpen
            project={project} ready={ready} onChange={onChange} onPreview={onPreviewEffect} onDraw={onDraw} />
        </div>
      )
    }

    if (selection.kind === 'pin') {
      return (
        <div className="control-section">
          <PinEffectsControl key={'pin:' + selection.id} stopId={selection.id || undefined} defaultOpen
            artwork={pinArtwork} project={project} ready={ready} onChange={onChange} onPreview={onPreviewEffect} />
        </div>
      )
    }

    if (selection.kind === 'annotation') {
      return (
        <div className="control-section">
          <Annotations project={project} active={selection.id === 'new' ? undefined : selection.id} ready={ready} busy={busy}
            onPlace={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? crypto.randomUUID(), name: layer?.text ?? '', kind: 'annotation' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'annotation', id }); if (at !== undefined) onSeek(at) }}
            onChange={(annotations: Annotation[], at?: number) => onChange({ annotations }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'image') {
      return (
        <div className="control-section">
          <ImageLayers project={project} active={selection.id === 'new' ? undefined : selection.id} busy={busy}
            importing={artworkLoading} error={artworkError || imageAssetsError}
            onImport={onImportImage}
            onSelect={(id, at) => { onSelect({ kind: 'image', id }); if (at !== undefined) onSeek(at) }}
            onChange={(nextImages: ImageLayer[], at?: number) => onChange({ images: nextImages }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'motion') {
      return (
        <div className="control-section">
          <Illustrations project={project} active={selection.id === 'new' ? undefined : selection.id} ready={ready} busy={busy}
            importing={artworkLoading} error={artworkError || imageAssetsError}
            onDraw={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? crypto.randomUUID(), name: layer?.name ?? 'Moving illustration', kind: 'path' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'motion', id }); if (at !== undefined) onSeek(at) }}
            onChange={(illustrations: Illustration[], at?: number) => onChange({ illustrations }, at === undefined ? undefined : at / fps)}
            onImport={onImportMotionArtwork} />
        </div>
      )
    }

    if (selection.kind === 'arrow') {
      return (
        <div className="control-section">
          <AttackArrowEditor project={project} active={selection.id === 'new' ? undefined : selection.id} position={position} ready={ready} busy={busy}
            onDraw={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? 'arrow-' + crypto.randomUUID(), name: layer?.name ?? 'Advance axis', kind: 'arrow' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'arrow', id }); if (at !== undefined) onSeek(at) }}
            onChange={(arrows: AttackArrow[], at?: number) => onChange({ arrows }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'strike') {
      return (
        <div className="control-section">
          <StrikeMarkerEditor project={project} active={selection.id === 'new' ? undefined : selection.id} position={position} ready={ready} busy={busy}
            onDraw={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? 'strike-' + crypto.randomUUID(), name: layer?.name ?? 'Reported strike', kind: 'strike' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'strike', id }); if (at !== undefined) onSeek(at) }}
            onChange={(strikes: StrikeMarker[], at?: number) => onChange({ strikes }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'overlay') {
      return (
        <div className="control-section">
          <NewsOverlayEditor project={project} active={selection.id === 'new' ? undefined : selection.id} position={position} busy={busy}
            onAdd={onAddNewsOverlay}
            onSelect={(id, at) => { onSelect({ kind: 'overlay', id }); if (at !== undefined) onSeek(at) }}
            onChange={(overlays: NewsOverlay[], at?: number) => onChange({ overlays }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'zone') {
      return (
        <div className="control-section">
          <ControlZoneEditor project={project} active={selection.id === 'new' ? undefined : selection.id} position={position} ready={ready} busy={busy}
            onDraw={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? 'zone-' + crypto.randomUUID(), name: layer?.name ?? 'Control zone', kind: 'zone' })
            }}
            onDrawMorph={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer.id, name: layer.name, kind: 'zoneMorph' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'zone', id }); if (at !== undefined) onSeek(at) }}
            onChange={(zones: ControlZone[], at?: number) => onChange({ zones }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'range') {
      return (
        <div className="control-section">
          <RangeRingEditor project={project} active={selection.id === 'new' ? undefined : selection.id} position={position} ready={ready} busy={busy}
            onDraw={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? 'range-' + crypto.randomUUID(), name: layer?.name ?? 'Threat radius', kind: 'range' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'range', id }); if (at !== undefined) onSeek(at) }}
            onChange={(rangeRings: RangeRing[], at?: number) => onChange({ rangeRings }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    if (selection.kind === 'unit') {
      return (
        <div className="control-section">
          <UnitSymbolEditor project={project} active={selection.id === 'new' ? undefined : selection.id} position={position} ready={ready} busy={busy}
            onDraw={layer => {
              onCancelCameraPreview()
              onDraw({ id: layer?.id ?? 'unit-' + crypto.randomUUID(), name: layer?.name ?? 'Unit', kind: 'unit' })
            }}
            onSelect={(id, at) => { onSelect({ kind: 'unit', id }); if (at !== undefined) onSeek(at) }}
            onChange={(units: UnitSymbol[], at?: number) => onChange({ units }, at === undefined ? undefined : at / fps)} />
        </div>
      )
    }

    return (
      <div className="control-section">
        <NarrationPanel track={voiceover} start={voiceoverStart} ready={ready} busy={busy}
          frames={frames} position={position} onSeek={onSeek} playing={playing} onPlay={onTogglePlay}
          onImport={onImportVoiceover}
          onOffset={narrationStart => onChange({ narrationStart }, narrationStart / fps)} />
      </div>
    )
  }

  return (
    <aside className="settings inspector inspector-panel" id="settings-panel" aria-label="Inspector">
      <div className="panel-bar inspector-header">
        <h2>{heading.icon}<span>{heading.title}</span></h2>
        {selection && (
          <button type="button" className="secondary-button inspector-back-btn" onClick={() => onSelect(undefined)}
            title="Back to Scene settings (Esc)">
            <ArrowLeft size={13} /> Scene
          </button>
        )}
      </div>
      <fieldset disabled={busy} className="inspector-fields">
        {renderBody()}
      </fieldset>
    </aside>
  )
}
