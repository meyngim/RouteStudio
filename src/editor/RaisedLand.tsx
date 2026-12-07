import { useEffect, useState } from 'react'
import { Layers3 } from 'lucide-react'
import { resolveTrigger, type Trigger } from '../effects'
import { landHeight, maxRaisedAreas, type LandStyle } from '../land'
import { getGeography, type GeographicLabel } from '../map/geography'
import { activeStops, type Project } from '../project'
import { fps, frameCount, legEasings, maxTimelineFrames, routeTimeline, timecode } from '../timeline'
import type { SketchRequest } from './RegionSketch'
import { TimeField } from './Timeline'

export function RaisedLandControl({ project, ready, onChange, onPreview, onDraw, defaultOpen = false, initialArea }: {
  project: Project, ready: boolean, onChange: (next: Partial<Project>, previewTime?: number) => void,
  onPreview: (start: number) => void, onDraw: (request: SketchRequest) => void,
  defaultOpen?: boolean, initialArea?: string,
}) {
  const stops = activeStops(project)
  const [open, setOpen] = useState(defaultOpen)
  const [catalog, setCatalog] = useState<GeographicLabel[]>([])
  const [failed, setFailed] = useState(false)
  const [selected, setSelected] = useState(initialArea ?? '')
  const routeCountries = new Map(stops.filter(stop => stop.code).map(stop => [stop.code, stop.country]))
  const current = selected || initialArea
  const area = current && (!current.startsWith('custom-') || project.land[current])
    ? current : routeCountries.keys().next().value ?? ''
  const countries = catalog.filter(label => label.kind === 'countries')
  const regions = catalog.filter(label => label.kind === 'regions')
  const labels = new Map(catalog.map(label => [label.kind === 'countries' ? label.id.slice(8) : label.id, label.name]))
  const custom = Object.entries(project.land).flatMap(([id, style]) => style.outline ? [{ id, name: style.outline.name }] : [])
  const style = project.land[area]
  const name = style?.outline?.name ?? routeCountries.get(area) ?? labels.get(area) ?? area
  const atLimit = Object.keys(project.land).length >= maxRaisedAreas
  const last = frameCount(project) - 1
  const start = style ? resolveTrigger(project, style.trigger) : undefined
  const options = [
    ...stops.map((city, index) => ({
      value: 'arrival:' + city.id, label: index === 0 ? 'Opening · ' + city.name : city.name + ' arrival',
      trigger: { kind: 'arrival', id: city.id } as Trigger,
    })),
    ...(routeTimeline(project)?.cues ?? []).map(cue => ({
      value: 'cue:' + cue.id, label: cue.name + ' · ' + timecode(cue.frame), trigger: { kind: 'cue', id: cue.id } as Trigger,
    })),
  ]
  const triggerValue = style?.trigger.kind === 'time' ? 'time' : style && style.trigger.kind + ':' + style.trigger.id

  useEffect(() => {
    if (!open) return
    let current = true
    setFailed(false)
    void getGeography().then(data => {
      if (current) setCatalog(data.labels.filter(label => label.kind !== 'cities')
        .sort((left, right) => left.name.localeCompare(right.name)))
    }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [open])

  function change(next: LandStyle, seek = true) {
    const frame = resolveTrigger(project, next.trigger)
    const time = seek && frame !== undefined ? Math.min(last, frame + next.rise) / fps : undefined
    onChange({ land: { ...project.land, [area]: next } }, time)
  }

  return <details className="graphics-details effect-details" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><Layers3 size={15} /> Raised land</summary>
    {open && <div className="effect-fields">
      <label className="effect-field">Area to raise
        <select aria-label="Area to raise" value={area} onChange={event => setSelected(event.target.value)}>
          {custom.length > 0 && <optgroup label="Custom regions">
            {custom.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </optgroup>}
          {!area && <option value="">Choose an area</option>}
          {routeCountries.size > 0 && <optgroup label="Route countries">
            {[...routeCountries].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </optgroup>}
          <optgroup label="Other countries">
            {countries.filter(label => !routeCountries.has(label.id.slice(8))).map(label =>
              <option key={label.id} value={label.id.slice(8)}>{label.name}</option>)}
          </optgroup>
          <optgroup label="Cambodia · provinces and municipality">
            {regions.filter(label => label.code === 'KHM').map(label =>
              <option key={label.id} value={label.id}>{label.name}</option>)}
          </optgroup>
          <optgroup label="Japan · prefectures">
            {regions.filter(label => label.code === 'JPN').map(label =>
              <option key={label.id} value={label.id}>{label.name}</option>)}
          </optgroup>
          {Object.keys(project.land).filter(id => !project.land[id].outline && !labels.has(id) && !routeCountries.has(id)).map(id =>
            <option key={id} value={id}>{id}</option>)}
        </select>
      </label>
      {failed && <p role="status">Area list unavailable. Close this section and try again.</p>}
      {!style && atLimit && <p role="status">Remove a raised area to add another. Limit {maxRaisedAreas}.</p>}
      {project.view === 'flat' && <button type="button" className="secondary-button" onClick={() =>
        onChange({ view: 'globe' }, start !== undefined && style ? Math.min(last, start + style.rise) / fps : undefined)}>Show raised land on 3D Globe</button>}
      {project.view === 'globe' && <>
        <button type="button" className="secondary-button" disabled={!ready || atLimit || last < 1}
          onClick={() => {
            const id = 'custom-' + crypto.randomUUID()
            onDraw({ id, name: 'Custom area', onSelect: () => setSelected(id) })
          }}>Draw custom region</button>
        {style?.outline && <button type="button" className="secondary-button" disabled={!ready}
          onClick={() => onDraw({ id: area, name, onSelect: () => setSelected(area) })}>Redraw outline</button>}
      </>}
      {!style ? area && <button type="button" className="secondary-button"
        disabled={!labels.has(area) || atLimit}
        onClick={() => {
          const city = stops.find(stop => stop.code === area)
          change({ height: area.startsWith('region-') ? 35 : 100, top: '#548f92', sides: '#23616c', trigger: city ? { kind: 'arrival', id: city.id } : { kind: 'time', frame: 0 },
            rise: fps, hold: fps * 2, lower: fps, easing: 'inOut' })
        }}>Raise {name}</button> : <>
        <label className="effect-field">Height · {style.height} km
          <input type="range" aria-label="Land height" {...landHeight} value={style.height}
            onChange={event => change({ ...style, height: Number(event.target.value) })} />
        </label>
        <div className="effect-pair">
          <label className="effect-field">Top color <input type="color" value={style.top}
            onChange={event => change({ ...style, top: event.target.value })} /></label>
          <label className="effect-field">Side color <input type="color" value={style.sides}
            onChange={event => change({ ...style, sides: event.target.value })} /></label>
        </div>
        <label className="effect-field">Rise trigger
          <select aria-label="Rise trigger" value={triggerValue} onChange={event =>
            change({ ...style, trigger: options.find(option => option.value === event.target.value)?.trigger
              ?? { kind: 'time', frame: start ?? 0 } })}>
            <option value="time">Exact time</option>
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            {triggerValue !== 'time' && !options.some(option => option.value === triggerValue) &&
              <option value={triggerValue} disabled>Trigger unavailable</option>}
          </select>
        </label>
        {style.trigger.kind === 'time' && <TimeField label="Rise starts" value={style.trigger.frame} min={0} max={last}
          onCommit={frame => change({ ...style, trigger: { kind: 'time', frame } })} />}
        <TimeField label="Rise duration" value={style.rise} min={1} max={maxTimelineFrames}
          onCommit={rise => change({ ...style, rise })} />
        <label className="effect-checkbox"><input type="checkbox" checked={style.lower === 0}
          onChange={event => change({ ...style, lower: event.target.checked ? 0 : fps }, false)} /> Keep raised until clip ends</label>
        {style.lower > 0 && <div className="effect-pair">
          <TimeField label="Hold duration" value={style.hold} min={0} max={maxTimelineFrames}
            onCommit={hold => change({ ...style, hold }, false)} />
          <TimeField label="Lower duration" value={style.lower} min={1} max={maxTimelineFrames}
            onCommit={lower => change({ ...style, lower }, false)} />
        </div>}
        <label className="effect-field">Land easing
          <select aria-label="Land easing" value={style.easing}
            onChange={event => change({ ...style, easing: event.target.value as LandStyle['easing'] })}>
            {Object.entries(legEasings).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div className="effect-preview">
          <span>{start === undefined ? 'Choose a trigger inside the clip.' : 'Starts at ' + timecode(start)}</span>
          <button type="button" className="secondary-button" disabled={!ready || start === undefined || project.view !== 'globe'}
            onClick={() => { if (start !== undefined) onPreview(start) }}>Preview rise</button>
        </div>
        <button type="button" className="secondary-button" onClick={() => {
          const remaining = { ...project.land }
          delete remaining[area]
          onChange({ land: remaining })
        }}>Remove {name} extrusion</button>
      </>}
    </div>}
  </details>
}
