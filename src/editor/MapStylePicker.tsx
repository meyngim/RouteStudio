import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Palette } from 'lucide-react'
import {
  flatStyleColors, globeStyleSliders, loadStyles, mapStyleNameLimit, maxSavedStyles,
  parseMapStyle, presetStyles, sameStyle, saveStyles, type MapStyle,
} from '../mapStyle'
import type { Project } from '../project'

export function MapStylePicker({ style, view, disabled, onChange }: {
  style: MapStyle, view: Project['view'], disabled: boolean, onChange: (style: MapStyle) => void,
}) {
  const picker = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [library, setLibrary] = useState(loadStyles)
  const [draft, setDraft] = useState<MapStyle>()
  const [error, setError] = useState('')
  const presetIndex = presetStyles.findIndex(preset => sameStyle(preset, style))
  const savedIndex = library.findIndex(saved => sameStyle(saved, style))
  const selected = presetIndex >= 0 ? 'preset-' + presetIndex : savedIndex >= 0 ? 'saved-' + savedIndex : ''

  function close(restoreFocus = false) {
    setOpen(false)
    setDraft(undefined)
    setError('')
    if (restoreFocus) toggle.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !picker.current?.contains(event.target)) close()
    }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [open])

  function beginCustomize() {
    setError('')
    setDraft({ ...style, name: presetIndex >= 0 ? style.name + ' Custom' : style.name })
  }

  function applyDraft(save: boolean) {
    const next = parseMapStyle(draft)
    if (!next || presetStyles.some(preset => preset.name.toLowerCase() === next.name.toLowerCase())) {
      setError('Enter a custom style name that differs from the built-in names.')
      return
    }
    if (save) {
      const index = library.findIndex(saved => saved.name.toLowerCase() === next.name.toLowerCase())
      if (index < 0 && library.length >= maxSavedStyles) {
        setError('Remove a saved style before adding another.')
        return
      }
      const updated = index < 0 ? [...library, next] : library.map((saved, i) => i === index ? next : saved)
      if (!saveStyles(updated)) {
        setError('This browser could not save the style. You can still apply it to this project.')
        return
      }
      setLibrary(updated)
    }
    onChange(next)
    close(true)
  }

  function removeSavedStyle() {
    const updated = library.filter((_, index) => index !== savedIndex)
    if (!saveStyles(updated)) {
      setError('This browser could not update the saved styles.')
      return
    }
    setLibrary(updated)
    setError('')
    picker.current?.querySelector('select')?.focus()
  }

  const nameExists = draft && library.some(saved => saved.name.toLowerCase() === draft.name.trim().toLowerCase())
  return (
    <div className="map-style" ref={picker} onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        close(true)
      }
    }}>
      <button type="button" className="map-style-toggle" ref={toggle} disabled={disabled} aria-label="Map style"
        title={'Map style · ' + style.name} aria-expanded={open && !disabled} aria-controls="map-style-panel"
        onClick={() => open ? close() : setOpen(true)}>
        <Palette size={15} aria-hidden="true" /><span>{style.name}</span><ChevronDown size={12} aria-hidden="true" />
      </button>
      {open && !disabled && <section className="map-style-panel" id="map-style-panel" aria-label="Map style options">
        <div className="map-style-grid" role="group" aria-label="Built-in map themes">
          {presetStyles.map((preset, index) => (
            <button key={preset.name} type="button" className="map-style-chip"
              aria-pressed={presetIndex === index}
              onClick={() => {
                onChange(preset)
                setDraft(undefined)
                setError('')
              }}>
              <span className="map-style-chip-swatches" aria-hidden="true">
                <i style={{ backgroundColor: preset.water }} />
                <i style={{ backgroundColor: preset.land }} />
                <i style={{ backgroundColor: preset.border }} />
              </span>
              <span>{preset.name}</span>
            </button>
          ))}
        </div>
        {library.length > 0 && (
          <div className="map-style-picker-row">
            <label htmlFor="map-style-select">Saved</label>
            <select id="map-style-select" value={savedIndex >= 0 ? 'saved-' + savedIndex : ''} onChange={event => {
              const index = Number(event.target.value.replace('saved-', ''))
              const next = library[index]
              if (next) onChange(next)
              setDraft(undefined)
              setError('')
            }}>
              <option value="">Choose saved style…</option>
              {library.map((saved, index) => <option key={saved.name} value={'saved-' + index}>{saved.name}</option>)}
            </select>
          </div>
        )}
        {view === 'flat' && <div className="map-style-swatches" aria-hidden="true">
          {[style.water, style.land, style.border, style.administrative].map((color, index) =>
            <span key={index} style={{ background: color }} />)}
        </div>}
        {!draft && <div className="map-style-actions">
          <button type="button" onClick={beginCustomize}>Customize</button>
          {savedIndex >= 0 && <button type="button" onClick={removeSavedStyle}>Remove saved style</button>}
        </div>}
        {draft && <form className="map-style-form" onSubmit={event => { event.preventDefault(); applyDraft(true) }}>
          <label className="map-style-picker-row">
            Name
            <input type="text" autoFocus value={draft.name} maxLength={mapStyleNameLimit}
              onChange={event => setDraft({ ...draft, name: event.target.value })} />
          </label>
          {view === 'flat' ? <fieldset>
            <legend>Flat map colors</legend>
            <div className="map-style-colors">
              {(Object.entries(flatStyleColors) as [keyof typeof flatStyleColors, string][]).map(([key, label]) =>
                <label key={key}>{label}
                  <input type="color" value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
                </label>)}
            </div>
          </fieldset> : <fieldset>
            <legend>Globe color grade</legend>
            {(Object.keys(globeStyleSliders) as (keyof typeof globeStyleSliders)[]).map(key => {
              const { label, min, max } = globeStyleSliders[key]
              return <label className="map-style-slider" key={key}>{label}
                <span aria-hidden="true">{draft[key].toFixed(2)}</span>
                <input type="range" aria-label={label} min={min} max={max} step="0.01" value={draft[key]}
                  onChange={event => setDraft({ ...draft, [key]: Number(event.target.value) })} />
              </label>
            })}
          </fieldset>}
          <label className="map-style-checkbox">
            <input type="checkbox" checked={draft.vignette}
              onChange={event => setDraft({ ...draft, vignette: event.target.checked })} /> Darken frame edges
          </label>
          <div className="map-style-actions">
            <button type="button" onClick={() => applyDraft(false)}>Apply</button>
            <button type="submit">{nameExists ? 'Update saved style' : 'Save & apply'}</button>
          </div>
        </form>}
        {error && <p role="alert">{error}</p>}
      </section>}
    </div>
  )
}
