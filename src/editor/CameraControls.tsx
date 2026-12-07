import { Palette, ZoomIn } from 'lucide-react'
import type { SketchRequest } from './RegionSketch'
import { RaisedLandControl } from './RaisedLand'
import { RouteStyleEditor } from './RouteStyle'
import { CountryEffectsControl, PinEffectsControl, type PinArtworkControls } from './MapEffects'
import {
  activeStops, cameraEasing, cameraFraming, closingLimits, labelLimit, openingLimits, routeColors,
  type CameraSettings, type Project,
} from '../project'

import { fps, frameCount, routeTimeline } from '../timeline'

type PreviewChange = (next: Partial<Project>, previewTime?: number) => void

function Distance({ id, label, value, limits, onChange }: {
  id: string, label: string, value: number, limits: typeof openingLimits, onChange: (value: number) => void,
}) {
  return (
    <div className="distance">
      <label className="zoom-label" htmlFor={id}>{label}<span>{value.toLocaleString()} km</span></label>
      <input id={id} type="range" min={limits.min} max={limits.max} step={limits.step} value={value}
        onChange={event => onChange(Number(event.target.value))} aria-valuetext={value + ' kilometers'} />
    </div>
  )
}

export function CameraControls({ project, onChange }: { project: Project, onChange: PreviewChange }) {
  const { camera, preset } = project
  const duration = frameCount(project) / fps
  const reveal = preset === 'reveal'
  const opening = reveal ? 'revealOpening' : 'opening'

  function changeCamera(next: Partial<CameraSettings>, at?: number) {
    onChange({ camera: { ...camera, ...next } }, at)
  }

  return (
    <div className="control-section">
      <h2><ZoomIn size={16} /> Camera</h2>
      <Distance id="opening-distance" label="Opening distance" value={camera[opening]} limits={openingLimits}
        onChange={value => changeCamera({ [opening]: value }, 0)} />
      <Distance id="closing-distance" label="Closing distance" value={camera.closing} limits={closingLimits}
        onChange={value => changeCamera({ closing: value }, duration)} />
      <div className="setting-row">
        <label htmlFor="camera-easing">Camera easing</label>
        <select id="camera-easing" value={camera.easing}
          onChange={event => changeCamera({ easing: event.target.value as CameraSettings['easing'] }, duration * 0.25)}>
          {Object.entries(cameraEasing).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      {!reveal && <div className="setting-row">
        <label htmlFor="camera-framing">Route overview</label>
        <select id="camera-framing" value={camera.framing}
          onChange={event => changeCamera({ framing: event.target.value as CameraSettings['framing'] }, duration * 0.48)}>
          {Object.entries(cameraFraming).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>}
    </div>
  )
}

export function GraphicsControls({ project, ready, onChange, onPreview, onDraw, pinArtwork }: {
  project: Project, ready: boolean, onChange: PreviewChange, onPreview: (start: number) => void,
  onDraw: (request: SketchRequest) => void, pinArtwork: PinArtworkControls,
}) {
  const stops = activeStops(project)
  const timeline = routeTimeline(project)
  const duration = frameCount(project) / fps
  return (
    <div className="control-section">
      <h2><Palette size={16} /> Map &amp; graphics</h2>
      <div className="checkboxes">
        <label><input type="checkbox" checked={project.flags} onChange={event => onChange({ flags: event.target.checked })} /> Flags</label>
        <label><input type="checkbox" checked={project.highlights} onChange={event => onChange({ highlights: event.target.checked })} /> Automatic land highlights</label>
      </div>
      <details className="graphics-details">
        <summary>Labels &amp; route color</summary>
        <div className="graphics-fields">
          {stops.map((city, index) => {
            const automaticTime = project.preset === 'reveal' || index === stops.length - 1 ? duration
              : index === 0 ? 0 : duration * (0.23 + (index / (stops.length - 1)) * 0.49)
            const at = timeline && index > 0 ? timeline.legs[index - 1].arrival / fps : automaticTime
            return (
              <label className="label-editor" key={city.id}>
                {city.name} label
                <input type="text" maxLength={labelLimit} placeholder={city.name}
                  value={Object.hasOwn(project.labels, city.id) ? project.labels[city.id] : ''}
                  onFocus={() => onChange({}, at)}
                  onChange={event => onChange({ labels: { ...project.labels, [city.id]: event.target.value } }, at)} />
              </label>
            )
          })}
          {project.preset !== 'reveal' &&
            <div className="color-options">
              <span>Route color</span>
              <div role="group" aria-label="Route color">
                {(Object.keys(routeColors) as Project['routeColor'][]).map(id => (
                  <button type="button" key={id} title={routeColors[id].name} aria-label={routeColors[id].name}
                    aria-pressed={project.routeColor === id} onClick={() => onChange({ routeColor: id, routeStyles: project.routeStyles.global
                      ? { ...project.routeStyles, global: { ...project.routeStyles.global, color: routeColors[id].value } }
                      : project.routeStyles }, duration * 0.53)}>
                    <i style={{ backgroundColor: routeColors[id].value }} />
                  </button>
                ))}
              </div>
            </div>}
        </div>
      </details>
      {project.preset !== 'reveal' && <RouteStyleEditor project={project} onChange={onChange} />}
      <CountryEffectsControl project={project} ready={ready} onChange={onChange} onPreview={onPreview} />
      <PinEffectsControl artwork={pinArtwork} project={project} ready={ready} onChange={onChange} onPreview={onPreview} />
      <RaisedLandControl project={project} ready={ready} onChange={onChange} onPreview={onPreview} onDraw={onDraw} />
    </div>
  )
}
