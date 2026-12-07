import { useEffect, useRef, useState } from 'react'
import { Flag, MapPin } from 'lucide-react'
import {
  countryEffects, countryPalettes, countryWidths, maxStyledCountries,
  defaultPinStyle, pinEffects, pinSizeLimits, resolveTrigger, type CountryStyle, type PinStyle, type Trigger,
} from '../effects'
import { activeStops, type City, type Project } from '../project'
import { fps, frameCount, maxTimelineFrames, routeTimeline, timecode } from '../timeline'
import { getGeography } from '../map/geography'
import { TimeField } from './Timeline'

type Change = (next: Partial<Project>, previewTime?: number) => void
type Preview = (start: number) => void

function EffectTiming({ project, styles, arrivals, ready, onChange, onPreview }: {
  project: Project, styles: CountryStyle | PinStyle, arrivals: City[], ready: boolean,
  onChange: (next: { trigger?: Trigger, duration?: number }) => void, onPreview: Preview,
}) {
  const { trigger, duration, effect } = styles
  const lastFrame = frameCount(project) - 1
  const start = resolveTrigger(project, trigger)
  const cues = routeTimeline(project)?.cues ?? []
  const opening = activeStops(project)[0].id
  const selected = trigger.kind === 'time' ? 'time' : trigger.kind + ':' + trigger.id
  const options = [
    ...arrivals.map(city => ({ value: 'arrival:' + city.id, label: city.id === opening ? 'Opening · ' + city.name : city.name + ' arrival',
      trigger: { kind: 'arrival', id: city.id } as const })),
    ...cues.map(cue => ({ value: 'cue:' + cue.id, label: 'Cue · ' + cue.name + ' · ' + timecode(cue.frame),
      trigger: { kind: 'cue', id: cue.id } as const })),
  ]
  const missing = trigger.kind !== 'time' && !options.some(option => option.value === selected)
  return <>
    <label className="effect-field">Trigger
      <select aria-label="Trigger" value={selected} onChange={event => {
        const choice = options.find(option => option.value === event.target.value)
        onChange({ trigger: choice?.trigger ?? { kind: 'time', frame: start ?? 0 } })
      }}>
        <option value="time">Exact time</option>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        {missing && <option value={selected} disabled>{trigger.kind === 'cue' ? 'Cue unavailable' : 'Arrival unavailable'}</option>}
      </select>
    </label>
    {trigger.kind === 'time' && <TimeField label="Start time" value={trigger.frame} min={0} max={lastFrame}
      onCommit={frame => onChange({ trigger: { kind: 'time', frame } })} />}
    {effect !== 'static' && <TimeField label="Effect duration" value={duration} min={1} max={maxTimelineFrames}
      onCommit={next => onChange({ duration: next })} />}
    <div className="effect-preview">
      <span>{start === undefined ? 'Choose a trigger inside the clip.' : 'Starts at ' + timecode(start)}</span>
      <button className="secondary-button" type="button" disabled={!ready || start === undefined}
        onClick={() => { if (start !== undefined) onPreview(start) }}>Preview effect</button>
    </div>
  </>
}

function effectPreviewTime(project: Project, style: CountryStyle | PinStyle) {
  const start = resolveTrigger(project, style.trigger)
  if (start === undefined) return undefined
  const offset = style.effect === 'static' ? 0 : Math.round(style.duration * (style.effect === 'outline' ? 0.7 : 0.35))
  return Math.min(frameCount(project) - 1, start + offset) / fps
}

export function CountryEffectsControl({ project, ready, onChange, onPreview, defaultOpen = false, initialCode }: {
  project: Project, ready: boolean, onChange: Change, onPreview: Preview, defaultOpen?: boolean, initialCode?: string,
}) {
  const stops = activeStops(project)
  const { countries } = project.effects
  const routeCountries = new Map(stops.filter(city => city.code).map(city => [city.code, city.country]))
  const [open, setOpen] = useState(defaultOpen)
  const [catalog, setCatalog] = useState<[string, string][]>([])
  const [selected, setSelected] = useState(initialCode ?? '')
  const [error, setError] = useState('')
  const code = selected || initialCode || routeCountries.keys().next().value || ''
  const style = countries[code]
  const arrivals = stops.filter(stop => stop.code === code)
  const name = routeCountries.get(code) ?? catalog.find(entry => entry[0] === code)?.[1] ?? code

  useEffect(() => {
    if (!open) return
    let current = true
    setError('')
    void getGeography().then(data => {
      if (current) setCatalog(data.labels.filter(label => label.kind === 'countries')
        .map((label): [string, string] => [label.id.slice('country-'.length), label.name])
        .sort((left, right) => left[1].localeCompare(right[1])))
    }, () => { if (current) setError('Country list unavailable. Close this section and try again.') })
    return () => { current = false }
  }, [open])

  function setStyle(next: CountryStyle) {
    onChange({ effects: { ...project.effects, countries: { ...countries, [code]: next } } }, effectPreviewTime(project, next))
  }

  function chooseCountry(next: string) {
    setSelected(next)
    const chosen = countries[next]
    if (chosen) {
      const at = effectPreviewTime(project, chosen)
      if (at !== undefined) onChange({}, at)
    }
  }

  const palette = style && Object.entries(countryPalettes)
    .find(([, colors]) => colors.fill === style.fill && colors.border === style.border)?.[0]
  const atLimit = Object.keys(countries).length >= maxStyledCountries
  const extraCodes = Object.keys(countries).filter(id => !routeCountries.has(id) && !catalog.some(([key]) => key === id))
  const available = catalog.some(([key]) => key === code)
  return <details className="graphics-details effect-details" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><Flag size={15} /> Country effects</summary>
    {open && <div className="effect-fields">
      <label className="effect-field">Country
        <select aria-label="Country" value={code} onChange={event => chooseCountry(event.target.value)}>
          {!code && <option value="">Choose a country</option>}
          {routeCountries.size > 0 && <optgroup label="On this route">
            {[...routeCountries].map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </optgroup>}
          {catalog.length > 0 && <optgroup label="Other countries">
            {catalog.filter(([id]) => !routeCountries.has(id)).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </optgroup>}
          {extraCodes.map(id => <option key={id} value={id}>{id} · saved style</option>)}
        </select>
      </label>
      {error && <p role="status">{error}</p>}
      {code && !style && <button className="secondary-button" type="button" disabled={!available || atLimit}
        onClick={() => {
          const arrival = arrivals[0]
          setStyle({ effect: 'fade', fill: countryPalettes.jade.fill, border: countryPalettes.jade.border, opacity: 0.48, width: 4, duration: fps,
            trigger: arrival ? { kind: 'arrival', id: arrival.id } : { kind: 'time', frame: 0 } })
        }}>Style {name}</button>}
      {!style && atLimit && <p role="status">Remove a country style to add another. Limit {maxStyledCountries}.</p>}
      {style && <>
        <label className="effect-field">Country animation
          <select aria-label="Country animation" value={style.effect}
            onChange={event => setStyle({ ...style, effect: event.target.value as CountryStyle['effect'] })}>
            {Object.entries(countryEffects).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="effect-field">Color preset
          <select aria-label="Color preset" value={palette ?? ''} onChange={event => {
            const colors = countryPalettes[event.target.value as keyof typeof countryPalettes]
            if (colors) setStyle({ ...style, fill: colors.fill, border: colors.border })
          }}>
            <option value="" disabled>Custom</option>
            {Object.entries(countryPalettes).map(([id, colors]) => <option key={id} value={id}>{colors.name}</option>)}
          </select>
        </label>
        <div className="effect-pair">
          <label className="effect-field">Fill color<input type="color" value={style.fill}
            onChange={event => setStyle({ ...style, fill: event.target.value })} /></label>
          <label className="effect-field">Border color<input type="color" value={style.border}
            onChange={event => setStyle({ ...style, border: event.target.value })} /></label>
        </div>
        <label className="effect-field">Fill opacity · {Math.round(style.opacity * 100)}%
          <input type="range" aria-label="Fill opacity" min="0" max="100" step="1" value={Math.round(style.opacity * 100)}
            onChange={event => setStyle({ ...style, opacity: Number(event.target.value) / 100 })} />
        </label>
        <label className="effect-field">Border width
          <select aria-label="Border width" value={style.width} onChange={event => setStyle({ ...style, width: Number(event.target.value) })}>
            {countryWidths.map(width => <option key={width} value={width}>{width} px</option>)}
          </select>
        </label>
        <EffectTiming key={code} project={project} styles={style} arrivals={stops} ready={ready}
          onChange={next => setStyle({ ...style, ...next })} onPreview={onPreview} />
        <button className="secondary-button" type="button" onClick={() => {
          const remaining = { ...countries }
          delete remaining[code]
          onChange({ effects: { ...project.effects, countries: remaining } })
        }}>Reset {name} style</button>
      </>}
    </div>}
  </details>
}

export type PinArtworkControls = {
  import: (id: string, file: File) => void
  importing: boolean
  pinId?: string
  error: string
  failed: string[]
}

export function PinEffectsControl({ project, ready, onChange, onPreview, artwork, defaultOpen = false, stopId }: {
  project: Project, ready: boolean, onChange: Change, onPreview: Preview, artwork: PinArtworkControls, defaultOpen?: boolean, stopId?: string,
}) {
  const input = useRef<HTMLInputElement>(null)
  const uploadId = useRef('')
  const stops = activeStops(project)
  const [selected, setSelected] = useState(stopId ?? '')
  const city = stops.find(stop => stop.id === (stopId ?? selected)) ?? stops.at(-1)!
  const pins = project.effects.pins
  const style = Object.hasOwn(pins, city.id) ? pins[city.id] : undefined
  const importingThisPin = artwork.importing && artwork.pinId === city.id
  const decodeFailed = style?.image && artwork.failed.includes(style.image)
  const error = (artwork.pinId === city.id && artwork.error) || (decodeFailed ? 'Pin artwork could not be decoded. Replace or remove it.' : '')

  function setStyle(next: PinStyle) {
    onChange({ effects: { ...project.effects, pins: { ...pins, [city.id]: next } } }, effectPreviewTime(project, next))
  }

  return <details className="graphics-details effect-details" open={defaultOpen || undefined}>
    <summary><MapPin size={15} /> Stop pins</summary>
    <div className="effect-fields">
      <label className="effect-field">Route stop
        <select aria-label="Route stop" value={city.id} onChange={event => setSelected(event.target.value)}>
          {stops.map(stop => <option value={stop.id} key={stop.id}>{stop.name}</option>)}
        </select>
      </label>
      <div className="pin-artwork">
        {style?.image && !decodeFailed && <img src={style.image} alt="Current pin artwork" />}
        <button className="secondary-button" type="button" disabled={artwork.importing} onClick={() => {
          uploadId.current = city.id
          input.current?.click()
        }}>{style?.image ? 'Replace pin artwork' : 'Upload pin artwork'}</button>
        {style?.image && <button className="secondary-button" type="button" disabled={importingThisPin}
          onClick={() => setStyle({ ...style, image: undefined })}>Use default marker</button>}
        <input ref={input} type="file" hidden tabIndex={-1} aria-label="Stop pin artwork file" accept=".png,.jpg,.jpeg,.webp"
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file && !artwork.importing) artwork.import(uploadId.current || city.id, file)
          }} />
      </div>
      {importingThisPin && <p role="status">Preparing pin artwork…</p>}
      {error && <p role="alert">{error}</p>}
      {!style ? <button className="secondary-button" type="button" disabled={importingThisPin}
        onClick={() => setStyle(defaultPinStyle(city.id))}>Customize {city.name} pin</button> : <>
        <label className="effect-field">Pin animation
          <select aria-label="Pin animation" value={style.effect} onChange={event => setStyle({ ...style, effect: event.target.value as PinStyle['effect'] })}>
            {Object.entries(pinEffects).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <div className="effect-pair">
          {(!style.image || style.effect === 'pulse') && <label className="effect-field">{style.image ? 'Pulse color' : 'Pin color'}
            <input type="color" value={style.color}
            onChange={event => setStyle({ ...style, color: event.target.value })} /></label>}
          <label className="effect-field">Pin size · {style.size} px
            <input type="range" aria-label="Pin size" min={pinSizeLimits.min} max={pinSizeLimits.max} step="1" value={style.size}
              onChange={event => setStyle({ ...style, size: Number(event.target.value) })} />
          </label>
        </div>
        <label className="effect-checkbox">
          <input type="checkbox" checked={style.callout} onChange={event => setStyle({ ...style, callout: event.target.checked })} />
          Show stop callout
        </label>
        <EffectTiming key={city.id} project={project} styles={style} arrivals={stops} ready={ready}
          onChange={next => setStyle({ ...style, ...next })} onPreview={onPreview} />
        <button type="button" className="secondary-button" disabled={importingThisPin} onClick={() => {
          const remaining = { ...pins }
          delete remaining[city.id]
          onChange({ effects: { ...project.effects, pins: remaining } })
        }}>Reset {city.name} pin</button>
      </>}
    </div>
  </details>
}
