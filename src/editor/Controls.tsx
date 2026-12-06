import { ChevronDown, Film, Globe2, Monitor, Plane, Plus, Route, Smartphone, Trash2, ZoomIn } from 'lucide-react'
import {
  activeStops, durationLimits, formats, fps, maxStops, presets, zoomLimits,
  type City, type Format, type Preset, type Project,
} from '../project'
import { CityFlag } from './CityPicker'

const icons = { flight: Plane, reveal: Globe2, journey: Route }

export function Controls({ project, busy, onChange, onPick, onRemove, onZoom }: {
  project: Project, busy: boolean, onChange: (next: Partial<Project>) => void,
  onPick: (index: number) => void, onRemove: (index: number) => void, onZoom: (zoom: number) => void,
}) {
  const stops = activeStops(project)
  const { width, height } = formats[project.format]

  return (
    <aside className="settings card" aria-label="Animation settings">
      <fieldset disabled={busy}>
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
          <h2>{project.preset === 'reveal' ? 'Location' : 'Route'}</h2>
          <div className="route">
            {stops.map((city: City, index) => {
              const actual = project.preset === 'flight' && index === 1 ? project.stops.length - 1 : index
              return (
                <div className="stop" key={city.id}>
                  <button type="button" className="stop-picker" aria-label={'Change ' + city.name} onClick={() => onPick(actual)}>
                    <span className="stop-flag"><CityFlag city={city} /></span>
                    <span className="stop-name"><strong>{city.name}</strong><small>{city.country}</small></span>
                    <ChevronDown size={15} />
                  </button>
                  {project.preset === 'journey' && stops.length > 2 &&
                    <button type="button" className="icon-button remove-stop" aria-label={'Remove ' + city.name} onClick={() => onRemove(actual)}><Trash2 size={15} /></button>}
                </div>
              )
            })}
          </div>
          {project.preset === 'journey' && stops.length < maxStops &&
            <button type="button" className="secondary-button add-stop" onClick={() => onPick(project.stops.length)}><Plus size={16} /> Add stop</button>}
        </div>

        <div className="control-section">
          <h2><ZoomIn size={16} /> Camera &amp; map</h2>
          <label className="zoom-label" htmlFor="close-up">Close-up distance <span>{project.zoom.toLocaleString()} km</span></label>
          <input id="close-up" type="range" min={zoomLimits.min} max={zoomLimits.max} step={zoomLimits.step}
            value={project.zoom} onChange={event => onZoom(Number(event.target.value))} aria-valuetext={project.zoom + ' kilometers'} />
          <div className="zoom-label zoom-extremes"><span>Closer</span><span>Wider</span></div>
          <div className="setting-row">
            <label htmlFor="theme">Map style</label>
            <select id="theme" value={project.theme} onChange={event => onChange({ theme: event.target.value as Project['theme'] })}>
              <option value="cinematic">Cinematic</option>
              <option value="natural">Natural</option>
            </select>
          </div>
          <div className="checkboxes">
            <label><input type="checkbox" checked={project.flags} onChange={event => onChange({ flags: event.target.checked })} /> Flags</label>
            <label><input type="checkbox" checked={project.highlights} onChange={event => onChange({ highlights: event.target.checked })} /> Land highlights</label>
          </div>
        </div>

        <div className="control-section">
          <h2><Film size={16} /> Video</h2>
          <div className="format" aria-label="Aspect ratio" role="group">
            {(Object.keys(formats) as Format[]).map(key => {
              const Icon = key === 'landscape' ? Monitor : Smartphone
              return <button type="button" key={key} aria-pressed={project.format === key} onClick={() => onChange({ format: key })}><Icon size={17} /> {formats[key].label}</button>
            })}
          </div>
          <div className="setting-row">
            <label htmlFor="clip-length">Duration</label>
            <select id="clip-length" value={project.duration} onChange={event => onChange({ duration: Number(event.target.value) })}>
              {Array.from({ length: durationLimits.max - durationLimits.min + 1 }, (_, index) => index + durationLimits.min)
                .map(time => <option key={time} value={time}>{time} sec</option>)}
            </select>
          </div>
          <div className="specs">{width} × {height} <span>·</span> {fps} fps</div>
        </div>
      </fieldset>
    </aside>
  )
}
