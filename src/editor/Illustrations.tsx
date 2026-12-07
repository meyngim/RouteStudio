import { useRef } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import type { Trigger } from '../effects'
import { illustrationArt, illustrationRange, illustrationSize, maxIllustrations, pathNameLimit, type Illustration } from '../illustrations'
import { activeStops, type Project } from '../project'
import { frameCount, legEasings, routeTimeline, timecode } from '../timeline'
import { TimeField } from './Timeline'

export function Illustrations({ project, active, ready, busy, importing, error, onDraw, onSelect, onChange, onImport }: {
  project: Project, active?: string, ready: boolean, busy: boolean, importing: boolean, error: string,
  onDraw: (layer?: Illustration) => void, onSelect: (id: string, at?: number) => void,
  onChange: (layers: Illustration[], at?: number) => void, onImport: (id: string, file: File) => void,
}) {
  const input = useRef<HTMLInputElement>(null)
  const { illustrations } = project
  const layer = illustrations.find(item => item.id === active) ?? illustrations.at(-1)
  const range = layer && illustrationRange(project, layer)
  const frames = frameCount(project)
  const triggers = [
    ...activeStops(project).map((city, index) => ({ label: index ? city.name + ' arrival' : 'Opening · ' + city.name,
      value: 'arrival:' + city.id, trigger: { kind: 'arrival', id: city.id } as Trigger })),
    ...(routeTimeline(project)?.cues ?? []).map(cue => ({ label: cue.name + ' · ' + timecode(cue.frame),
      value: 'cue:' + cue.id, trigger: { kind: 'cue', id: cue.id } as Trigger })),
  ]
  const triggerValue = layer?.start.kind === 'time' ? 'time' : layer && layer.start.kind + ':' + layer.start.id

  function update(next: Illustration, seek = false) {
    onChange(illustrations.map(item => item.id === next.id ? next : item),
      seek ? illustrationRange(project, next)?.start : undefined)
  }

  return <section className="timeline image-editor" aria-label="Moving illustrations">
    <fieldset disabled={busy || importing}>
      <div className="timeline-heading">
        <h2>Moving illustrations</h2>
        <button type="button" className="secondary-button" disabled={!ready || illustrations.length >= maxIllustrations}
          onClick={() => onDraw()}><Pencil size={15} /> Draw path</button>
      </div>
      {importing && <p role="status">Preparing artwork…</p>}
      {error && <p role="alert">{error}</p>}
      {layer && <>
        <div className="image-layer-head">
          <label className="effect-field">Motion layer
            <select aria-label="Motion layer" value={layer.id} onChange={event => {
              const item = illustrations.find(entry => entry.id === event.target.value)!
              onSelect(item.id, illustrationRange(project, item)?.start)
            }}>{illustrations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <button type="button" className="secondary-button" disabled={!ready} onClick={() => onDraw(layer)}>Redraw path</button>
          <button type="button" className="icon-button" aria-label="Remove motion layer"
            onClick={() => onChange(illustrations.filter(item => item.id !== layer.id))}><Trash2 size={15} /></button>
        </div>
        <div className="image-layer-fields" key={layer.id}>
          <label className="effect-field">Layer name
            <input key={layer.name} defaultValue={layer.name} maxLength={pathNameLimit} onBlur={event => {
              const name = event.target.value.trim() || layer.name
              event.target.value = name
              if (name !== layer.name) update({ ...layer, name })
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
          </label>
          <label className="effect-field">Artwork
            <select aria-label="Artwork" value={layer.image ? 'custom' : layer.art} onChange={event =>
              update({ ...layer, art: event.target.value as Illustration['art'], image: undefined })}>
              {layer.image && <option value="custom">Uploaded artwork</option>}
              {Object.entries(illustrationArt).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <div className="effect-field">
            <button type="button" className="secondary-button" onClick={() => input.current?.click()}>
              {layer.image ? 'Replace artwork' : 'Upload artwork'}
            </button>
            <input ref={input} type="file" hidden aria-label="Illustration artwork file" accept=".png,.jpg,.jpeg,.webp"
              onChange={event => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) onImport(layer.id, file)
              }} />
          </div>
          <label className="effect-field">Motion start trigger
            <select aria-label="Motion start trigger" value={triggerValue} onChange={event => update({ ...layer,
              start: triggers.find(trigger => trigger.value === event.target.value)?.trigger
                ?? { kind: 'time', frame: range?.start ?? 0 } }, true)}>
              <option value="time">Exact time</option>
              {triggers.map(trigger => <option value={trigger.value} key={trigger.value}>{trigger.label}</option>)}
              {triggerValue !== 'time' && !triggers.some(trigger => trigger.value === triggerValue) &&
                <option value={triggerValue} disabled>Trigger unavailable</option>}
            </select>
          </label>
          {layer.start.kind === 'time' ? <TimeField label="Motion in" value={layer.start.frame} min={0} max={frames - 2}
            onCommit={frame => update({ ...layer, start: { kind: 'time', frame } }, true)} />
            : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
          <TimeField label="Motion out" value={range?.end ?? 0} min={Math.min(frames, (range?.start ?? 0) + 2)} max={frames}
            disabled={!range || range.start > frames - 2} onCommit={frame => { if (range) update({ ...layer, length: frame - range.start }) }} />
          <label className="effect-field">Motion easing
            <select aria-label="Motion easing" value={layer.easing} onChange={event => update({ ...layer, easing: event.target.value as Illustration['easing'] })}>
              {Object.entries(legEasings).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select>
          </label>
          <label className="effect-field">Direction
            <select aria-label="Direction" value={layer.heading} onChange={event => update({ ...layer, heading: event.target.value as Illustration['heading'] })}>
              <option value="path">Follow path</option><option value="fixed">Fixed screen angle</option>
            </select>
          </label>
          <label className="effect-field">Rotation offset · {layer.rotation}°
            <input aria-label="Rotation offset" type="range" min={-180} max={180} step={5} value={layer.rotation}
              onChange={event => update({ ...layer, rotation: Number(event.target.value) })} />
          </label>
          <label className="effect-field">Start size · {layer.size}%
            <input aria-label="Start size" type="range" {...illustrationSize} value={layer.size}
              onChange={event => update({ ...layer, size: Number(event.target.value) })} />
          </label>
          <label className="effect-field">End size · {layer.endSize}%
            <input aria-label="End size" type="range" {...illustrationSize} value={layer.endSize}
              onChange={event => update({ ...layer, endSize: Number(event.target.value) })} />
          </label>
        </div>
      </>}
    </fieldset>
  </section>
}
