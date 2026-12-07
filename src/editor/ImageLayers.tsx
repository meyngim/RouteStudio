import { useRef } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react'
import { resolveTrigger, type Trigger } from '../effects'
import { imageRange, imageTransitions, maxImages, type ImageLayer } from '../layers'
import { activeStops, type Project } from '../project'
import { frameCount, routeTimeline, timecode } from '../timeline'
import { TimeField } from './Timeline'

export function ImageLayers({ project, active, busy, importing, error, onSelect, onImport, onChange }: {
  project: Project, active?: string, busy: boolean, importing: boolean, error: string,
  onSelect: (id: string, frame?: number) => void, onImport: (file: File) => void,
  onChange: (images: ImageLayer[], preview?: number) => void,
}) {
  const input = useRef<HTMLInputElement>(null)
  const { images } = project
  const image = images.find(layer => layer.id === active) ?? images.at(-1)
  const stops = activeStops(project)
  const frames = frameCount(project)
  const range = image && imageRange(project, image)
  const triggers = [
    ...stops.map(city => ({ label: city.id === stops[0].id ? 'Opening · ' + city.name : city.name + ' arrival', value: 'arrival:' + city.id, trigger: { kind: 'arrival', id: city.id } as Trigger })),
    ...(routeTimeline(project)?.cues ?? []).map(cue => ({ label: cue.name + ' · ' + timecode(cue.frame),
      value: 'cue:' + cue.id, trigger: { kind: 'cue', id: cue.id } as Trigger })),
  ]
  const value = image?.start.kind === 'time' ? 'time' : image && image.start.kind + ':' + image.start.id

  function update(next: ImageLayer, seek = false) {
    onChange(images.map(layer => layer.id === next.id ? next : layer), seek ? resolveTrigger(project, next.start) : undefined)
  }

  function reorder(offset: number) {
    const index = images.indexOf(image!)
    const copy = images.slice()
    copy[index] = copy[index + offset]
    copy[index + offset] = image!
    onChange(copy)
  }

  return <section className="timeline image-editor" aria-label="Timed images">
    <fieldset disabled={busy || importing}>
      <div className="timeline-heading">
        <h2>Timed images</h2>
        <button type="button" className="secondary-button" disabled={images.length >= maxImages} onClick={() => input.current?.click()}>
          <ImagePlus size={16} /> Add image
        </button>
        <input ref={input} type="file" hidden aria-label="Local image file" accept=".png,.jpg,.jpeg,.webp" onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) onImport(file)
        }} />
      </div>
      {importing && <p role="status">Preparing image…</p>}
      {error && <p role="alert">{error}</p>}
      {image && <>
        <div className="image-layer-head">
          <label className="effect-field">Image layer
            <select aria-label="Image layer" value={image.id} onChange={event => {
              const item = images.find(layer => layer.id === event.target.value)!
              onSelect(item.id, resolveTrigger(project, item.start))
            }}>
              {images.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
          </label>
          <button type="button" className="icon-button" aria-label="Send image backward" disabled={images.indexOf(image) === 0} onClick={() => reorder(-1)}><ArrowDown size={15} /></button>
          <button type="button" className="icon-button" aria-label="Bring image forward" disabled={images.indexOf(image) === images.length - 1} onClick={() => reorder(1)}><ArrowUp size={15} /></button>
          <button type="button" className="icon-button" title="Remove image" aria-label="Remove image"
            onClick={() => onChange(images.filter(layer => layer !== image))}><Trash2 size={15} /></button>
        </div>
        <div className="image-layer-fields" key={image.id}>
          <label className="effect-field">Start trigger
            <select aria-label="Image start trigger" value={value} onChange={event =>
              update({ ...image, start: triggers.find(trigger => trigger.value === event.target.value)?.trigger
                ?? { kind: 'time', frame: range?.start ?? 0 } }, true)}>
              <option value="time">Exact time</option>
              {triggers.map(trigger => <option value={trigger.value} key={trigger.value}>{trigger.label}</option>)}
              {value !== 'time' && !triggers.some(trigger => trigger.value === value) && <option value={value} disabled>Trigger unavailable</option>}
            </select>
          </label>
          {image.start.kind === 'time' ? <TimeField label="Image in" value={image.start.frame} min={0} max={frames - 1}
            onCommit={frame => update({ ...image, start: { kind: 'time', frame } }, true)} />
            : <span className="image-in">{range ? 'In ' + timecode(range.start) : 'Select a start trigger'}</span>}
          <TimeField label="Image out" value={range?.end ?? 0} min={Math.min(frames, (range?.start ?? 0) + 1)} max={frames}
            disabled={!range} onCommit={frame => { if (range) update({ ...image, length: frame - range.start }) }} />
          <label className="effect-field">Attach to
            <select aria-label="Attach image to" value={image.stop ?? ''} onChange={event => update(event.target.value
              ? { ...image, stop: event.target.value, x: 15, y: -12 } : { ...image, stop: undefined, x: 77, y: 24 })}>
              <option value="">Screen</option>
              {stops.map(city => <option value={city.id} key={city.id}>{city.name}</option>)}
              {image.stop && !stops.some(city => city.id === image.stop) && <option value={image.stop} disabled>Stop unavailable</option>}
            </select>
          </label>
          {([{ key: 'x', label: 'Horizontal position', min: image.stop ? -100 : 0, max: 100, scale: 1 },
            { key: 'y', label: 'Vertical position', min: image.stop ? -100 : 0, max: 100, scale: 1 },
            { key: 'width', label: 'Image width', min: 5, max: 100, scale: 1 },
            { key: 'opacity', label: 'Image opacity', min: 0, max: 100, scale: 100 }] as const).map(({ key, label, min, max, scale }) =>
            <label className="effect-field" key={key}>{label} · {Math.round(image[key] * scale)}%
              <input aria-label={label} type="range" min={min} max={max} value={Math.round(image[key] * scale)}
                onChange={event => update({ ...image, [key]: Number(event.target.value) / scale })} />
            </label>)}
          {(['enter', 'exit'] as const).map(key => <label className="effect-field" key={key}>
            {key === 'enter' ? 'Entrance' : 'Exit'}
            <select aria-label={key === 'enter' ? 'Entrance' : 'Exit'} value={image[key]}
              onChange={event => update({ ...image, [key]: event.target.value as ImageLayer[typeof key] })}>
              {Object.entries(imageTransitions).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>)}
        </div>
      </>}
    </fieldset>
  </section>
}
