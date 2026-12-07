import { MapPin, Trash2 } from 'lucide-react'
import { annotationRange, annotationSize, annotationTextLimit, maxAnnotations, normalizeAnnotationText, type Annotation } from '../annotations'
import type { Trigger } from '../effects'
import { activeStops, type Project } from '../project'
import { frameCount, routeTimeline, timecode } from '../timeline'
import { TimeField } from './Timeline'

export function Annotations({ project, active, ready, busy, onPlace, onSelect, onChange }: {
  project: Project, active?: string, ready: boolean, busy: boolean,
  onPlace: (layer?: Annotation) => void, onSelect: (id: string, at?: number) => void,
  onChange: (annotations: Annotation[], at?: number) => void,
}) {
  const { annotations } = project
  const layer = annotations.find(item => item.id === active) ?? annotations.at(-1)
  const range = layer && annotationRange(project, layer)
  const frames = frameCount(project)
  const triggers = [
    ...activeStops(project).map((city, index) => ({ label: index ? city.name + ' arrival' : 'Opening · ' + city.name,
      value: 'arrival:' + city.id, trigger: { kind: 'arrival', id: city.id } as Trigger })),
    ...(routeTimeline(project)?.cues ?? []).map(cue => ({ label: cue.name + ' · ' + timecode(cue.frame),
      value: 'cue:' + cue.id, trigger: { kind: 'cue', id: cue.id } as Trigger })),
  ]
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: Annotation, seek = false) {
    onChange(annotations.map(item => item.id === next.id ? next : item),
      seek ? annotationRange(project, next)?.start : undefined)
  }

  return <section className="timeline image-editor" aria-label="Timed annotations">
    <fieldset disabled={busy}>
      <div className="timeline-heading">
        <h2>Timed annotations</h2>
        <button type="button" className="secondary-button" disabled={!ready || annotations.length >= maxAnnotations}
          onClick={() => onPlace()}><MapPin size={15} /> Add map text</button>
      </div>
      {layer && <>
        <div className="image-layer-head">
          <label className="effect-field">Text layer
            <select aria-label="Text layer" value={layer.id} onChange={event => {
              const item = annotations.find(entry => entry.id === event.target.value)!
              onSelect(item.id, annotationRange(project, item)?.start)
            }}>{annotations.map(item => <option key={item.id} value={item.id}>{item.text}</option>)}</select>
          </label>
          <button type="button" className="secondary-button" disabled={!ready} onClick={() => onPlace(layer)}>Move anchor</button>
          <button type="button" className="icon-button" aria-label="Remove annotation"
            onClick={() => onChange(annotations.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
        </div>
        <div className="image-layer-fields" key={layer.id}>
          <label className="effect-field">Text
            <input key={layer.text} defaultValue={layer.text} maxLength={annotationTextLimit} onBlur={event => {
              const text = normalizeAnnotationText(event.target.value) || layer.text
              event.target.value = text
              if (text !== layer.text) update({ ...layer, text })
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
          </label>
          <div className="effect-field">
            <span>Anchor</span>
            <output>{layer.anchor[1].toFixed(4)}°, {layer.anchor[0].toFixed(4)}°</output>
          </div>
          <label className="effect-field">Text start trigger
            <select aria-label="Text start trigger" value={triggerValue} onChange={event => update({ ...layer,
              start: triggers.find(trigger => trigger.value === event.target.value)?.trigger
                ?? { kind: 'time', frame: range?.start ?? 0 } }, true)}>
              <option value="time">Exact time</option>
              {triggers.map(trigger => <option value={trigger.value} key={trigger.value}>{trigger.label}</option>)}
              {triggerValue !== 'time' && !triggers.some(trigger => trigger.value === triggerValue) &&
                <option value={triggerValue} disabled>Trigger unavailable</option>}
            </select>
          </label>
          {layer.start.kind === 'time' ? <TimeField label="Text in" value={layer.start.frame} min={0} max={frames - 1}
            onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
          <TimeField label="Text out" value={range?.end ?? 0} min={Math.min(frames, (range?.start ?? 0) + 1)} max={frames}
            disabled={!range} onCommit={frame => { if (range) update({ ...layer, length: frame - range.start }) }} />
          <label className="effect-field">Text size · {layer.size} px
            <input aria-label="Text size" type="range" {...annotationSize} value={layer.size}
              onChange={event => update({ ...layer, size: Number(event.target.value) })} />
          </label>
          <label className="effect-field">Accent color
            <input type="color" value={layer.color} onChange={event => update({ ...layer, color: event.target.value })} />
          </label>
          <label className="effect-checkbox"><input type="checkbox" checked={layer.fade}
            onChange={event => update({ ...layer, fade: event.target.checked })} /> Fade in and out</label>
        </div>
      </>}
    </fieldset>
  </section>
}
