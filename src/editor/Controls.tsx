import type { PinArtworkControls } from './MapEffects'
import { Fragment, useState } from 'react'
import { ChevronDown, Film, Globe2, Map, Monitor, Palette, Plane, Plus, Route, Smartphone, Square, Trash2, Video } from 'lucide-react'
import {
  activeStops, durationLimits, formats, fps, maxStops, presets, stopZoomLevels,
  type City, type Format, type Preset, type Project,
} from '../project'
import { resolveTrigger } from '../effects'
import { frameCount, routeTimeline, timecode, type Timeline } from '../timeline'
import { CityFlag } from './CityPicker'
import type { SketchRequest } from './RegionSketch'
import { CameraControls, GraphicsControls } from './CameraControls'
import { QuickRouteLeg } from './QuickRouteLeg'
import { MapControls } from './MapControls'
import { StopOrder, type StopOrderControls } from './StopOrder'

const icons = { flight: Plane, reveal: Globe2, journey: Route }
const inspectorTabs = {
  map: { label: 'Map', icon: Map },
  camera: { label: 'Camera', icon: Video }, graphics: { label: 'Graphics', icon: Palette },
  video: { label: 'Video', icon: Film },
} as const
export type InspectorTab = keyof typeof inspectorTabs

export function ProjectPanel({ project, busy, onChange, onPick, onRemove, onTiming, onLegTiming, order, ready, onLegPath, onResetLegPath }: {
  project: Project, busy: boolean, onChange: (next: Partial<Project>, previewTime?: number) => void,
  order: StopOrderControls, ready: boolean,
  onLegPath: (index: number) => void, onResetLegPath: (from: string, to: string) => void,
  onPick: (index: number) => void, onRemove: (index: number) => void, onTiming: () => void, onLegTiming: (timeline: Timeline) => void,
}) {
  const stops = activeStops(project)
  const [ordering, setOrdering] = useState(false)
  const canOrder = stops.length > 1
  return <aside className="settings card project-panel" id="project-panel" aria-label="Project and route">
    <div className="panel-bar"><h2>Project</h2></div>
    <fieldset disabled={busy} className="inspector-fields">
      <div className="control-section">
        <h2>Animation</h2>
        <div className="presets" role="group" aria-label="Animation preset">
          {(Object.keys(presets) as Preset[]).map(key => {
            const Icon = icons[key]
            return <button type="button" key={key} aria-pressed={project.preset === key} onClick={() => onChange({ preset: key })}><Icon size={17} />{presets[key].label}</button>
          })}
        </div>
        <p className="setting-description">{presets[project.preset].description}</p>
      </div>

      <div className="control-section stop-section">
        <div className="route-section-heading">
          <h2>{project.preset === 'reveal' ? 'Location' : 'Route'}</h2>
          {canOrder && <button type="button" className="secondary-button" aria-expanded={ordering}
            onClick={() => setOrdering(!ordering)}>{ordering ? 'Done' : 'Reorder stops'}</button>}
        </div>
        {canOrder && ordering ? <StopOrder stops={stops} controls={order} /> : <div className="route">
          {stops.map((city: City, index) => {
            const actual = project.preset === 'flight' && index === 1 ? project.stops.length - 1 : index
            return (
              <Fragment key={city.id}>
                {index > 0 && <QuickRouteLeg project={project} from={stops[index - 1]} to={city} index={index - 1}
                  ready={ready} onPath={onLegPath} onResetPath={onResetLegPath} onTiming={onLegTiming} onStyle={(routeStyles, at) => onChange({ routeStyles }, at)} />}
                <div className="project-stop">
                  <div className="stop">
                    <button type="button" className="stop-picker" aria-label={'Change ' + city.name} onClick={() => onPick(actual)}>
                      <span className="stop-flag"><CityFlag city={city} /></span>
                      <span className="stop-name"><strong>{city.name}</strong><small>{city.custom ? city.latitude.toFixed(4) + '°, ' + city.longitude.toFixed(4) + '°' : city.country}</small></span>
                      <ChevronDown size={15} />
                    </button>
                    {project.preset === 'journey' && stops.length > 2 &&
                      <button type="button" className="icon-button remove-stop" aria-label={'Remove ' + city.name} onClick={() => onRemove(actual)}><Trash2 size={15} /></button>}
                  </div>
                  <label className="stop-zoom">Camera zoom
                    <select aria-label={city.name + ' camera zoom'} value={Object.hasOwn(project.stopZoom, city.id) ? project.stopZoom[city.id] : 100}
                      onChange={event => {
                        const zoom = Number(event.target.value)
                        const stopZoom = { ...project.stopZoom, [city.id]: zoom }
                        if (zoom === 100) delete stopZoom[city.id]
                        const frame = project.preset === 'reveal' ? frameCount(project) - 1
                          : resolveTrigger(project, { kind: 'arrival', id: city.id }) ?? 0
                        onChange({ stopZoom }, frame / fps)
                      }}>
                      {stopZoomLevels.map(zoom => <option key={zoom} value={zoom}>{zoom}%</option>)}
                    </select>
                  </label>
                </div>
              </Fragment>
            )
          })}
        </div>}
        {!ordering && project.preset === 'journey' && stops.length < maxStops &&
          <button type="button" className="secondary-button add-stop" onClick={() => onPick(project.stops.length)}><Plus size={16} /> Add stop</button>}
      </div>
      {project.preset !== 'reveal' && <div className="control-section">
        <button type="button" className="secondary-button route-timing-link" onClick={onTiming}>
          <Route size={15} /> Edit route timing
        </button>
      </div>}
    </fieldset>
  </aside>
}

export function Controls({ project, ready, busy, tab, onTab, onChange, onPreview, onDraw, pinArtwork }: {
  project: Project, ready: boolean, busy: boolean, tab: InspectorTab, onTab: (tab: InspectorTab) => void, onChange: (next: Partial<Project>, previewTime?: number) => void,
  onPreview: (start: number) => void, onDraw: (request: SketchRequest) => void, pinArtwork: PinArtworkControls,
}) {
  const { width, height } = formats[project.format]

  return (
    <aside className="settings card inspector" id="settings-panel" aria-label="Animation settings">
      <div className="inspector-nav" role="group" aria-label="Settings sections">
        {Object.entries(inspectorTabs).map(([id, { label, icon: Icon }]) => (
          <button type="button" key={id} aria-pressed={tab === id} aria-controls={'settings-' + id}
            onClick={() => onTab(id as InspectorTab)}><Icon size={16} />{label}</button>
        ))}
      </div>
      <fieldset disabled={busy} className="inspector-fields">
        <div id="settings-map" hidden={tab !== 'map'}><MapControls project={project} onChange={onChange} /></div>
        <div id="settings-camera" hidden={tab !== 'camera'}><CameraControls project={project} onChange={onChange} /></div>
        <div id="settings-graphics" hidden={tab !== 'graphics'}>
          <GraphicsControls pinArtwork={pinArtwork} project={project} ready={ready} onChange={onChange} onPreview={onPreview} onDraw={onDraw} />
        </div>
        <div id="settings-video" hidden={tab !== 'video'}>
          <div className="control-section">
            <h2><Film size={16} /> Video</h2>
            <div className="format format-options" aria-label="Aspect ratio" role="group">
              {(Object.keys(formats) as Format[]).map(key => {
                const Icon = key === 'landscape' ? Monitor : key === 'square' ? Square : Smartphone
                return <button type="button" key={key} title={formats[key].name} aria-pressed={project.format === key} onClick={() => onChange({ format: key })}><Icon size={17} /> {formats[key].label}</button>
              })}
            </div>
            <div className="setting-row">
              <label htmlFor="clip-length">Duration</label>
              {routeTimeline(project) ? <output id="clip-length">{timecode(frameCount(project))}</output> : <select id="clip-length" value={project.duration} onChange={event => onChange({ duration: Number(event.target.value) })}>
                {Array.from({ length: durationLimits.max - durationLimits.min + 1 }, (_, index) => index + durationLimits.min)
                  .map(time => <option key={time} value={time}>{time} sec</option>)}
              </select>}
            </div>
            <div className="specs">{width} × {height} <span>·</span> {fps} fps</div>
          </div>
        </div>
      </fieldset>
    </aside>
  )
}
