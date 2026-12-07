import { Crosshair, MoveUpRight, PanelBottom, Plus, Trash2 } from 'lucide-react'
import type { Trigger } from '../effects'
import {
  arrowNameLimit, arrowRange, arrowWidthLimits, createDefaultOverlay, maxAttackArrows, maxNewsOverlays, maxStrikeMarkers,
  newsSidePresets, overlayKinds, overlayLabel, overlayPositions, overlayRange, strikeIcons, strikeNameLimit, strikeRange,
  strikeSizeLimits, type AttackArrow, type LegendShape, type NewsOverlay, type OverlayKind, type StrikeMarker,
} from '../newsLayers'
import { activeStops, type Project } from '../project'
import { frameCount, legEasings, maxTimelineFrames, routeTimeline, timecode } from '../timeline'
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

function SideSwatches({ value, onChange }: { value: string, onChange: (color: string) => void }) {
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

export function AttackArrowEditor({ project, active, position, ready, busy, onDraw, onSelect, onChange }: {
  project: Project
  active?: string
  position: number
  ready: boolean
  busy: boolean
  onDraw: (layer?: AttackArrow) => void
  onSelect: (id: string, at?: number) => void
  onChange: (arrows: AttackArrow[], at?: number) => void
}) {
  const { arrows } = project
  const layer = arrows.find(item => item.id === active) ?? arrows.at(-1)
  const range = layer && arrowRange(project, layer)
  const frames = frameCount(project)
  const triggers = useTriggerOptions(project)
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: AttackArrow, seek = false) {
    const nextList = arrows.map(item => item.id === next.id ? next : item)
    const nextRange = seek ? arrowRange(project, next) : undefined
    onChange(nextList, nextRange ? Math.min(frames - 1, nextRange.drawEnd) : undefined)
  }

  return (
    <section className="timeline image-editor" aria-label="Advance arrows">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Advance arrows</h2>
          <button type="button" className="secondary-button" disabled={!ready || arrows.length >= maxAttackArrows}
            onClick={() => onDraw()}><MoveUpRight size={15} /> Draw arrow</button>
        </div>
        {!layer ? (
          <p className="setting-description">Draw a curved advance or attack arrow directly on the map at frame {timecode(position)}.</p>
        ) : <>
          <div className="image-layer-head">
            <label className="effect-field">Arrow layer
              <select aria-label="Arrow layer" value={layer.id} onChange={event => {
                const item = arrows.find(entry => entry.id === event.target.value)!
                onSelect(item.id, arrowRange(project, item)?.drawEnd)
              }}>{arrows.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            </label>
            <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDraw(layer)}>Redraw</button>
            <button type="button" className="icon-button" aria-label="Remove arrow"
              onClick={() => onChange(arrows.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
          </div>
          <div className="image-layer-fields" key={layer.id}>
            <label className="effect-field">Name
              <input key={layer.name} defaultValue={layer.name} maxLength={arrowNameLimit} onBlur={event => {
                const name = event.target.value.trim() || layer.name
                event.target.value = name
                if (name !== layer.name) update({ ...layer, name })
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
            <div className="effect-field">
              <span>Color</span>
              <SideSwatches value={layer.color} onChange={color => update({ ...layer, color })} />
            </div>
            <label className="effect-field">Line style
              <select aria-label="Line style" value={layer.style} onChange={event =>
                update({ ...layer, style: event.target.value as AttackArrow['style'] })}>
                <option value="solid">Solid fill</option>
                <option value="dashed">Dashed advance</option>
              </select>
            </label>
            <label className="effect-field">Width · {layer.width} px
              <input aria-label="Arrow width" type="range" {...arrowWidthLimits} value={layer.width}
                onChange={event => update({ ...layer, width: Number(event.target.value) })} />
            </label>
            {layer.style === 'solid' && (
              <label className="effect-checkbox">
                <input type="checkbox" checked={layer.taper}
                  onChange={event => update({ ...layer, taper: event.target.checked })} />
                Tapered tail
              </label>
            )}
            <label className="effect-field">Start trigger
              <select aria-label="Arrow start trigger" value={triggerValue} onChange={event => update({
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
              <TimeField label="Start time" value={layer.start.frame} min={0} max={frames - 1}
                onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            ) : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
            <TimeField label="Draw duration" value={layer.drawLength} min={1} max={maxTimelineFrames}
              onCommit={drawLength => update({ ...layer, drawLength }, true)} />
            <TimeField label="Hold after draw" value={layer.holdLength} min={0} max={maxTimelineFrames}
              onCommit={holdLength => update({ ...layer, holdLength })} />
            <label className="effect-field">Draw easing
              <select aria-label="Draw easing" value={layer.easing}
                onChange={event => update({ ...layer, easing: event.target.value as AttackArrow['easing'] })}>
                {Object.entries(legEasings).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          </div>
        </>}
      </fieldset>
    </section>
  )
}

export function StrikeMarkerEditor({ project, active, position, ready, busy, onDraw, onSelect, onChange }: {
  project: Project
  active?: string
  position: number
  ready: boolean
  busy: boolean
  onDraw: (layer?: StrikeMarker) => void
  onSelect: (id: string, at?: number) => void
  onChange: (strikes: StrikeMarker[], at?: number) => void
}) {
  const { strikes } = project
  const layer = strikes.find(item => item.id === active) ?? strikes.at(-1)
  const range = layer && strikeRange(project, layer)
  const frames = frameCount(project)
  const triggers = useTriggerOptions(project)
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: StrikeMarker, seek = false) {
    const nextList = strikes.map(item => item.id === next.id ? next : item)
    const nextRange = seek ? strikeRange(project, next) : undefined
    onChange(nextList, nextRange ? Math.min(frames - 1, nextRange.start + Math.round(next.duration * 0.25)) : undefined)
  }

  return (
    <section className="timeline image-editor" aria-label="Strike markers">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Strike markers</h2>
          <button type="button" className="secondary-button" disabled={!ready || strikes.length >= maxStrikeMarkers}
            onClick={() => onDraw()}><Crosshair size={15} /> Place strikes</button>
        </div>
        {!layer ? (
          <p className="setting-description">Place one or staggered multi-point impact markers on the map at frame {timecode(position)}.</p>
        ) : <>
          <div className="image-layer-head">
            <label className="effect-field">Strike layer
              <select aria-label="Strike layer" value={layer.id} onChange={event => {
                const item = strikes.find(entry => entry.id === event.target.value)!
                onSelect(item.id, strikeRange(project, item)?.start)
              }}>{strikes.map(item => <option key={item.id} value={item.id}>{item.name} ({item.points.length})</option>)}</select>
            </label>
            <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDraw(layer)}>Redraw</button>
            <button type="button" className="icon-button" aria-label="Remove strike marker"
              onClick={() => onChange(strikes.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
          </div>
          <div className="image-layer-fields" key={layer.id}>
            <label className="effect-field">Label
              <input key={layer.name} defaultValue={layer.name} maxLength={strikeNameLimit} onBlur={event => {
                const name = event.target.value.trim() || layer.name
                event.target.value = name
                if (name !== layer.name) update({ ...layer, name })
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
            <div className="effect-field">
              <span>Color</span>
              <SideSwatches value={layer.color} onChange={color => update({ ...layer, color })} />
            </div>
            <label className="effect-field">Icon style
              <select aria-label="Icon style" value={layer.icon}
                onChange={event => update({ ...layer, icon: event.target.value as StrikeMarker['icon'] })}>
                {Object.entries(strikeIcons).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <label className="effect-field">Blast radius · {layer.size} px
              <input aria-label="Blast radius" type="range" {...strikeSizeLimits} value={layer.size}
                onChange={event => update({ ...layer, size: Number(event.target.value) })} />
            </label>
            <label className="effect-field">Shockwave rings · {layer.rings}
              <input aria-label="Shockwave rings" type="range" min={1} max={4} step={1} value={layer.rings}
                onChange={event => update({ ...layer, rings: Number(event.target.value) })} />
            </label>
            <label className="effect-field">Start trigger
              <select aria-label="Strike start trigger" value={triggerValue} onChange={event => update({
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
              <TimeField label="Start time" value={layer.start.frame} min={0} max={frames - 1}
                onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            ) : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
            <label className="effect-field">Burst duration · {layer.duration} f
              <input aria-label="Burst duration" type="range" min={6} max={180} step={2} value={layer.duration}
                onChange={event => update({ ...layer, duration: Number(event.target.value) })} />
            </label>
            {layer.points.length > 1 && (
              <label className="effect-field">Point stagger · {layer.stagger} f
                <input aria-label="Point stagger" type="range" min={0} max={60} step={1} value={layer.stagger}
                  onChange={event => update({ ...layer, stagger: Number(event.target.value) })} />
              </label>
            )}
            <label className="effect-checkbox">
              <input type="checkbox" checked={layer.linger}
                onChange={event => update({ ...layer, linger: event.target.checked })} />
              Keep marker visible after burst
            </label>
          </div>
        </>}
      </fieldset>
    </section>
  )
}

export function NewsOverlayEditor({ project, active, position, busy, onAdd, onSelect, onChange }: {
  project: Project
  active?: string
  position: number
  busy: boolean
  onAdd: (kind: OverlayKind) => void
  onSelect: (id: string, at?: number) => void
  onChange: (overlays: NewsOverlay[], at?: number) => void
}) {
  const { overlays } = project
  const layer = overlays.find(item => item.id === active) ?? overlays.at(-1)
  const range = layer && overlayRange(project, layer)
  const frames = frameCount(project)
  const triggers = useTriggerOptions(project)
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id
  const atLimit = overlays.length >= maxNewsOverlays

  function update(next: NewsOverlay, seek = false) {
    onChange(overlays.map(item => item.id === next.id ? next : item), seek ? overlayRange(project, next)?.start : undefined)
  }

  return (
    <section className="timeline image-editor" aria-label="Broadcast overlays">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Broadcast overlays</h2>
        </div>
        <div className="news-add-row" role="group" aria-label="Add broadcast overlay">
          {(Object.keys(overlayKinds) as OverlayKind[]).map(kind => (
            <button key={kind} type="button" className="secondary-button" disabled={atLimit} onClick={() => onAdd(kind)}>
              <Plus size={13} /> {overlayKinds[kind]}
            </button>
          ))}
        </div>
        {!layer ? (
          <p className="setting-description">Add lower thirds, animated date counters, map legends, or source credits starting at {timecode(position)}.</p>
        ) : <>
          <div className="image-layer-head">
            <label className="effect-field">Overlay
              <select aria-label="Broadcast overlay" value={layer.id} onChange={event => {
                const item = overlays.find(entry => entry.id === event.target.value)!
                onSelect(item.id, overlayRange(project, item)?.start)
              }}>
                {overlays.map(item => (
                  <option key={item.id} value={item.id}>{overlayKinds[item.kind]}: {overlayLabel(item)}</option>
                ))}
              </select>
            </label>
            <button type="button" className="icon-button" aria-label="Remove broadcast overlay"
              onClick={() => onChange(overlays.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
          </div>

          <div className="image-layer-fields" key={layer.id}>
            {layer.kind === 'lowerThird' && <>
              <label className="effect-field">Headline
                <input key={layer.title} defaultValue={layer.title} maxLength={80} onBlur={event => {
                  const title = event.target.value.trim() || layer.title
                  event.target.value = title
                  if (title !== layer.title) update({ ...layer, title })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
              </label>
              <label className="effect-field">Subheadline
                <input key={layer.subtitle} defaultValue={layer.subtitle} maxLength={120} onBlur={event => {
                  const subtitle = event.target.value.trim()
                  event.target.value = subtitle
                  if (subtitle !== layer.subtitle) update({ ...layer, subtitle })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
              </label>
            </>}

            {layer.kind === 'dateCounter' && <>
              <label className="effect-field">Label
                <input key={layer.label} defaultValue={layer.label} maxLength={40} onBlur={event => {
                  const label = event.target.value.trim()
                  event.target.value = label
                  if (label !== layer.label) update({ ...layer, label })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
              </label>
              <label className="effect-field">Start date
                <input type="date" value={layer.startDate} onChange={event => {
                  if (event.target.value) update({ ...layer, startDate: event.target.value })
                }} />
              </label>
              <label className="effect-field">End date
                <input type="date" value={layer.endDate} onChange={event => {
                  if (event.target.value) update({ ...layer, endDate: event.target.value })
                }} />
              </label>
            </>}

            {layer.kind === 'legend' && <>
              <label className="effect-field">Legend title
                <input key={layer.title} defaultValue={layer.title} maxLength={48} onBlur={event => {
                  const title = event.target.value.trim()
                  event.target.value = title
                  if (title !== layer.title) update({ ...layer, title })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
              </label>
              <div className="effect-field">
                <span>Legend items</span>
                <div className="legend-editor-list">
                  {layer.entries.map((entry, idx) => (
                    <div key={idx} className="legend-entry-row">
                      <input type="color" aria-label={`Item ${idx + 1} color`} value={entry.color}
                        onChange={event => update({
                          ...layer,
                          entries: layer.entries.map((e, i) => i === idx ? { ...e, color: event.target.value } : e),
                        })} />
                      <select aria-label={`Item ${idx + 1} shape`} value={entry.shape}
                        onChange={event => update({
                          ...layer,
                          entries: layer.entries.map((e, i) => i === idx ? { ...e, shape: event.target.value as LegendShape } : e),
                        })}>
                        <option value="swatch">Box</option>
                        <option value="arrow">Arrow</option>
                        <option value="strike">Strike</option>
                      </select>
                      <input type="text" maxLength={48} defaultValue={entry.label} aria-label={`Item ${idx + 1} label`}
                        onBlur={event => {
                          const label = event.target.value.trim() || entry.label
                          event.target.value = label
                          if (label !== entry.label) {
                            update({ ...layer, entries: layer.entries.map((e, i) => i === idx ? { ...e, label } : e) })
                          }
                        }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
                      {layer.entries.length > 1 && (
                        <button type="button" className="icon-button" aria-label="Remove item"
                          onClick={() => update({ ...layer, entries: layer.entries.filter((_, i) => i !== idx) })}>
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                  {layer.entries.length < 6 && (
                    <button type="button" className="secondary-button"
                      onClick={() => update({
                        ...layer,
                        entries: [...layer.entries, { label: 'New item', color: '#4a9eff', shape: 'swatch' }],
                      })}>
                      <Plus size={13} /> Add legend item
                    </button>
                  )}
                </div>
              </div>
            </>}

            {layer.kind === 'source' && (
              <label className="effect-field">Credit text
                <input key={layer.text} defaultValue={layer.text} maxLength={120} onBlur={event => {
                  const text = event.target.value.trim() || layer.text
                  event.target.value = text
                  if (text !== layer.text) update({ ...layer, text })
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
              </label>
            )}

            <label className="effect-field">Screen corner
              <select aria-label="Screen corner" value={layer.position}
                onChange={event => update({ ...layer, position: event.target.value as NewsOverlay['position'] })}>
                {Object.entries(overlayPositions).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
            <div className="effect-field">
              <span>Accent color</span>
              <SideSwatches value={layer.accent} onChange={accent => update({ ...layer, accent })} />
            </div>
            <label className="effect-field">Start trigger
              <select aria-label="Overlay start trigger" value={triggerValue} onChange={event => update({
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
            <label className="effect-checkbox">
              <input type="checkbox" checked={layer.fade}
                onChange={event => update({ ...layer, fade: event.target.checked })} />
              Fade in and out
            </label>
          </div>
        </>}
      </fieldset>
    </section>
  )
}

export { PanelBottom }
