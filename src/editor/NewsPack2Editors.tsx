import { Hexagon, Radar, Shield, Trash2 } from 'lucide-react'
import type { Trigger } from '../effects'
import { newsSidePresets } from '../newsLayers'
import {
  frontLineStyles, maxControlZones, maxRangeRings, maxUnitSymbols, rangeNameLimit, rangeRadiusLimits,
  rangeRingRange, unitAffiliations, unitNameLimit, unitRange, unitSizeLimits, unitSymbolRegistry,
  zoneHatches, zoneNameLimit, zoneRange,
  type ControlZone, type RangeRing, type UnitAffiliation, type UnitSymbol, type UnitSymbolKind,
} from '../newsPack2'
import { activeStops, type Project } from '../project'
import { frameCount, maxTimelineFrames, routeTimeline, timecode } from '../timeline'
import { TimeField } from './Timeline'

function useTriggerOptions(project: Project) {
  return [
    ...activeStops(project).map((city, index) => ({
      label: index ? city.name + ' arrival' : 'Opening · ' + city.name,
      value: 'arrival:' + city.id,
      trigger: { kind: 'arrival', id: city.id } as Trigger,
    })),
    ...(routeTimeline(project)?.cues ?? []).map(cue => ({
      label: cue.name + ' · ' + timecode(cue.frame),
      value: 'cue:' + cue.id,
      trigger: { kind: 'cue', id: cue.id } as Trigger,
    })),
  ]
}

function ColorSwatches({ value, onChange }: { value: string, onChange: (color: string) => void }) {
  return (
    <div className="news-presets" role="group" aria-label="Color presets">
      {Object.entries(newsSidePresets).map(([key, preset]) => (
        <button key={key} type="button" className="news-swatch-btn" title={preset.label} aria-label={preset.label}
          aria-pressed={value.toLowerCase() === preset.color} onClick={() => onChange(preset.color)}>
          <i style={{ backgroundColor: preset.color }} />
        </button>
      ))}
      <input type="color" aria-label="Custom color" value={value} onChange={event => onChange(event.target.value)} />
    </div>
  )
}

export function ControlZoneEditor({ project, active, position, ready, busy, onDraw, onDrawMorph, onSelect, onChange }: {
  project: Project
  active?: string
  position: number
  ready: boolean
  busy: boolean
  onDraw: (layer?: ControlZone) => void
  onDrawMorph: (layer: ControlZone) => void
  onSelect: (id: string, at?: number) => void
  onChange: (zones: ControlZone[], at?: number) => void
}) {
  const { zones } = project
  const layer = zones.find(item => item.id === active) ?? zones.at(-1)
  const range = layer && zoneRange(project, layer)
  const frames = frameCount(project)
  const triggers = useTriggerOptions(project)
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: ControlZone, seek = false) {
    onChange(zones.map(item => item.id === next.id ? next : item), seek ? zoneRange(project, next)?.start : undefined)
  }

  return (
    <section className="timeline image-editor" aria-label="Control zones">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Control zones</h2>
          <button type="button" className="secondary-button" disabled={!ready || zones.length >= maxControlZones}
            onClick={() => onDraw()}><Hexagon size={15} /> Draw zone</button>
        </div>
        {!layer ? (
          <p className="setting-description">Draw a territory polygon or import GeoJSON/KML from Layers at {timecode(position)}.</p>
        ) : <>
          <div className="image-layer-head">
            <label className="effect-field">Zone layer
              <select aria-label="Zone layer" value={layer.id} onChange={event => {
                const item = zones.find(entry => entry.id === event.target.value)!
                onSelect(item.id, zoneRange(project, item)?.start)
              }}>{zones.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </label>
            <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDraw(layer)}>Redraw</button>
            <button type="button" className="icon-button" aria-label="Remove control zone"
              onClick={() => onChange(zones.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
          </div>

          <div className="image-layer-fields" key={layer.id}>
            <label className="effect-field">Name
              <input key={layer.name} defaultValue={layer.name} maxLength={zoneNameLimit} onBlur={event => {
                const name = event.target.value.trim() || layer.name
                event.target.value = name
                if (name !== layer.name) update({ ...layer, name })
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
            <div className="effect-field">
              <span>Fill &amp; border color</span>
              <ColorSwatches value={layer.fill} onChange={color => update({ ...layer, fill: color, border: color })} />
            </div>
            <label className="effect-field">Fill opacity · {Math.round(layer.opacity * 100)}%
              <input aria-label="Zone fill opacity" type="range" min={0} max={0.85} step={0.05} value={layer.opacity}
                onChange={event => update({ ...layer, opacity: Number(event.target.value) })} />
            </label>
            <label className="effect-field">Hatch pattern
              <select aria-label="Hatch pattern" value={layer.hatch}
                onChange={event => update({ ...layer, hatch: event.target.value as ControlZone['hatch'] })}>
                {Object.entries(zoneHatches).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="effect-field">Front-line border
              <select aria-label="Front-line border" value={layer.frontLine}
                onChange={event => update({ ...layer, frontLine: event.target.value as ControlZone['frontLine'] })}>
                {Object.entries(frontLineStyles).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>

            <div className="effect-field">
              <span>Shape morph (Date A → Date B)</span>
              <div className="inspector-row-actions">
                <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDrawMorph(layer)}>
                  {layer.morphRing ? 'Redraw end shape' : 'Draw end shape'}
                </button>
                {layer.morphRing && (
                  <button type="button" className="secondary-button" onClick={() => update({ ...layer, morphRing: undefined })}>
                    Clear morph
                  </button>
                )}
              </div>
            </div>
            {layer.morphRing && <>
              <TimeField label="Morph delay" value={layer.morphDelay} min={0} max={maxTimelineFrames}
                onCommit={morphDelay => update({ ...layer, morphDelay })} />
              <TimeField label="Morph duration" value={layer.morphDuration} min={1} max={maxTimelineFrames}
                onCommit={morphDuration => update({ ...layer, morphDuration })} />
            </>}

            <label className="effect-field">Source attribution
              <input key={layer.source} placeholder="e.g. ISW / DeepState / OpenStreetMap" defaultValue={layer.source} maxLength={120}
                onBlur={event => {
                  const source = event.target.value.trim()
                  if (source !== layer.source) update({ ...layer, source })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
            <label className="effect-field">As of date
              <input key={layer.asOf} placeholder="YYYY-MM-DD" defaultValue={layer.asOf} maxLength={24}
                onBlur={event => {
                  const asOf = event.target.value.trim()
                  if (asOf !== layer.asOf) update({ ...layer, asOf })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>

            <label className="effect-field">Start trigger
              <select aria-label="Zone start trigger" value={triggerValue} onChange={event => update({
                ...layer,
                start: triggers.find(trigger => trigger.value === event.target.value)?.trigger
                  ?? { kind: 'time', frame: range?.start ?? 0 },
              }, true)}>
                <option value="time">Exact time</option>
                {triggers.map(trigger => <option value={trigger.value} key={trigger.value}>{trigger.label}</option>)}
                {triggerValue !== 'time' && !triggers.some(trigger => trigger.value === triggerValue) &&
                  <option value={triggerValue} disabled>Trigger unavailable</option>}
              </select>
            </label>
            {layer.start.kind === 'time' ? (
              <TimeField label="In" value={layer.start.frame} min={0} max={frames - 1}
                onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            ) : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
            <TimeField label="Out" value={range?.end ?? 0} min={Math.min(frames, (range?.start ?? 0) + 1)} max={frames}
              disabled={!range} onCommit={frame => { if (range) update({ ...layer, length: frame - range.start }) }} />
          </div>
        </>}
      </fieldset>
    </section>
  )
}

export function RangeRingEditor({ project, active, position, ready, busy, onDraw, onSelect, onChange }: {
  project: Project
  active?: string
  position: number
  ready: boolean
  busy: boolean
  onDraw: (layer?: RangeRing) => void
  onSelect: (id: string, at?: number) => void
  onChange: (rings: RangeRing[], at?: number) => void
}) {
  const { rangeRings } = project
  const layer = rangeRings.find(item => item.id === active) ?? rangeRings.at(-1)
  const range = layer && rangeRingRange(project, layer)
  const frames = frameCount(project)
  const triggers = useTriggerOptions(project)
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: RangeRing, seek = false) {
    onChange(rangeRings.map(item => item.id === next.id ? next : item), seek ? rangeRingRange(project, next)?.start : undefined)
  }

  return (
    <section className="timeline image-editor" aria-label="Range rings">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Range rings</h2>
          <button type="button" className="secondary-button" disabled={!ready || rangeRings.length >= maxRangeRings}
            onClick={() => onDraw()}><Radar size={15} /> Place ring</button>
        </div>
        {!layer ? (
          <p className="setting-description">Place a geodesic threat or weapon range ring at frame {timecode(position)}.</p>
        ) : <>
          <div className="image-layer-head">
            <label className="effect-field">Range layer
              <select aria-label="Range layer" value={layer.id} onChange={event => {
                const item = rangeRings.find(entry => entry.id === event.target.value)!
                onSelect(item.id, rangeRingRange(project, item)?.start)
              }}>{rangeRings.map(item => <option key={item.id} value={item.id}>{item.name} ({item.radiusKm} km)</option>)}</select>
            </label>
            <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDraw(layer)}>Move</button>
            <button type="button" className="icon-button" aria-label="Remove range ring"
              onClick={() => onChange(rangeRings.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
          </div>

          <div className="image-layer-fields" key={layer.id}>
            <label className="effect-field">Name
              <input key={layer.name} defaultValue={layer.name} maxLength={rangeNameLimit} onBlur={event => {
                const name = event.target.value.trim() || layer.name
                event.target.value = name
                if (name !== layer.name) update({ ...layer, name })
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
            <label className="effect-field">Radius (km) · {layer.radiusKm} km
              <input aria-label="Radius in kilometers" type="number" min={rangeRadiusLimits.min} max={rangeRadiusLimits.max}
                step={10} value={layer.radiusKm} onChange={event => {
                  const val = Math.max(rangeRadiusLimits.min, Math.min(rangeRadiusLimits.max, Number(event.target.value) || 100))
                  update({ ...layer, radiusKm: val })
                }} />
            </label>
            <label className="effect-field">Display unit
              <select aria-label="Display unit" value={layer.unit} onChange={event => update({ ...layer, unit: event.target.value as RangeRing['unit'] })}>
                <option value="km">Kilometers (km)</option>
                <option value="mi">Miles (mi)</option>
              </select>
            </label>
            <div className="effect-field">
              <span>Color</span>
              <ColorSwatches value={layer.color} onChange={color => update({ ...layer, color })} />
            </div>
            <label className="effect-field">Fill opacity · {Math.round(layer.fillOpacity * 100)}%
              <input aria-label="Range fill opacity" type="range" min={0} max={0.45} step={0.03} value={layer.fillOpacity}
                onChange={event => update({ ...layer, fillOpacity: Number(event.target.value) })} />
            </label>
            <label className="effect-checkbox">
              <input type="checkbox" checked={layer.sweep} onChange={event => update({ ...layer, sweep: event.target.checked })} />
              Animated radar sweep
            </label>
            <label className="effect-checkbox">
              <input type="checkbox" checked={layer.showLabel} onChange={event => update({ ...layer, showLabel: event.target.checked })} />
              Show distance label
            </label>
            <label className="effect-field">Start trigger
              <select aria-label="Range start trigger" value={triggerValue} onChange={event => update({
                ...layer,
                start: triggers.find(trigger => trigger.value === event.target.value)?.trigger
                  ?? { kind: 'time', frame: range?.start ?? 0 },
              }, true)}>
                <option value="time">Exact time</option>
                {triggers.map(trigger => <option value={trigger.value} key={trigger.value}>{trigger.label}</option>)}
                {triggerValue !== 'time' && !triggers.some(trigger => trigger.value === triggerValue) &&
                  <option value={triggerValue} disabled>Trigger unavailable</option>}
              </select>
            </label>
            {layer.start.kind === 'time' ? (
              <TimeField label="In" value={layer.start.frame} min={0} max={frames - 1}
                onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            ) : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
            <TimeField label="Out" value={range?.end ?? 0} min={Math.min(frames, (range?.start ?? 0) + 1)} max={frames}
              disabled={!range} onCommit={frame => { if (range) update({ ...layer, length: frame - range.start }) }} />
          </div>
        </>}
      </fieldset>
    </section>
  )
}

export function UnitSymbolEditor({ project, active, position, ready, busy, onDraw, onSelect, onChange }: {
  project: Project
  active?: string
  position: number
  ready: boolean
  busy: boolean
  onDraw: (layer?: UnitSymbol) => void
  onSelect: (id: string, at?: number) => void
  onChange: (units: UnitSymbol[], at?: number) => void
}) {
  const { units } = project
  const layer = units.find(item => item.id === active) ?? units.at(-1)
  const range = layer && unitRange(project, layer)
  const frames = frameCount(project)
  const triggers = useTriggerOptions(project)
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: UnitSymbol, seek = false) {
    onChange(units.map(item => item.id === next.id ? next : item), seek ? unitRange(project, next)?.start : undefined)
  }

  return (
    <section className="timeline image-editor" aria-label="Unit symbols">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Unit symbols</h2>
          <button type="button" className="secondary-button" disabled={!ready || units.length >= maxUnitSymbols}
            onClick={() => onDraw()}><Shield size={15} /> Place unit</button>
        </div>
        {!layer ? (
          <p className="setting-description">Place simplified NATO-style unit markers (infantry, armor, air, drone) at frame {timecode(position)}.</p>
        ) : <>
          <div className="image-layer-head">
            <label className="effect-field">Unit layer
              <select aria-label="Unit layer" value={layer.id} onChange={event => {
                const item = units.find(entry => entry.id === event.target.value)!
                onSelect(item.id, unitRange(project, item)?.start)
              }}>{units.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </label>
            <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDraw(layer)}>Move</button>
            <button type="button" className="icon-button" aria-label="Remove unit symbol"
              onClick={() => onChange(units.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
          </div>

          <div className="image-layer-fields" key={layer.id}>
            <label className="effect-field">Label
              <input key={layer.name} defaultValue={layer.name} maxLength={unitNameLimit} onBlur={event => {
                const name = event.target.value.trim() || layer.name
                event.target.value = name
                if (name !== layer.name) update({ ...layer, name })
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
            <label className="effect-field">Unit type
              <select aria-label="Unit type" value={layer.symbol}
                onChange={event => update({ ...layer, symbol: event.target.value as UnitSymbolKind })}>
                {Object.entries(unitSymbolRegistry).map(([id, meta]) => <option key={id} value={id}>{meta.label}</option>)}
              </select>
            </label>
            <label className="effect-field">Affiliation
              <select aria-label="Affiliation" value={layer.affiliation}
                onChange={event => update({ ...layer, affiliation: event.target.value as UnitAffiliation })}>
                {Object.entries(unitAffiliations).map(([id, meta]) => <option key={id} value={id}>{meta.label}</option>)}
              </select>
            </label>
            <label className="effect-field">Symbol size · {layer.size} px
              <input aria-label="Symbol size" type="range" {...unitSizeLimits} value={layer.size}
                onChange={event => update({ ...layer, size: Number(event.target.value) })} />
            </label>
            <label className="effect-checkbox">
              <input type="checkbox" checked={layer.showLabel} onChange={event => update({ ...layer, showLabel: event.target.checked })} />
              Show unit label
            </label>
            <label className="effect-field">Start trigger
              <select aria-label="Unit start trigger" value={triggerValue} onChange={event => update({
                ...layer,
                start: triggers.find(trigger => trigger.value === event.target.value)?.trigger
                  ?? { kind: 'time', frame: range?.start ?? 0 },
              }, true)}>
                <option value="time">Exact time</option>
                {triggers.map(trigger => <option value={trigger.value} key={trigger.value}>{trigger.label}</option>)}
                {triggerValue !== 'time' && !triggers.some(trigger => trigger.value === triggerValue) &&
                  <option value={triggerValue} disabled>Trigger unavailable</option>}
              </select>
            </label>
            {layer.start.kind === 'time' ? (
              <TimeField label="In" value={layer.start.frame} min={0} max={frames - 1}
                onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            ) : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
            <TimeField label="Out" value={range?.end ?? 0} min={Math.min(frames, (range?.start ?? 0) + 1)} max={frames}
              disabled={!range} onCommit={frame => { if (range) update({ ...layer, length: frame - range.start }) }} />
          </div>
        </>}
      </fieldset>
    </section>
  )
}
