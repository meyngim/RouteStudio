import { useEffect, useRef, useState } from 'react'
import { MapPin, Search, X } from 'lucide-react'
import { customStopNameLimit, flagUrl, type City } from '../project'
import { getCities, normalizePlace, type Coordinate } from '../map/geography'

export function CityFlag({ city }: { city: City }) {
  const [failed, setFailed] = useState(false)
  const src = flagUrl(city)
  return src && !failed
    ? <img src={src} width={24} height={24} alt="" onError={() => setFailed(true)} />
    : <MapPin size={16} />
}

export function CityPicker({ title, unavailable, current, onSelect, onClose, onCustom, onPickMap, picking, mapReady }: {
  title: string, unavailable: Set<string>, current?: City, onSelect: (city: City) => void, onClose: () => void,
  onCustom: (name: string, point: Coordinate) => void, onPickMap: (name: string) => void, picking: boolean, mapReady: boolean,
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<'cities' | 'custom'>(current?.custom ? 'custom' : 'cities')
  const [name, setName] = useState(current?.custom ? current.name : '')
  const [latitude, setLatitude] = useState(current?.custom ? String(current.latitude) : '')
  const [longitude, setLongitude] = useState(current?.custom ? String(current.longitude) : '')
  const [query, setQuery] = useState('')
  const [cities, setCities] = useState<City[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    const element = dialog.current!
    if (picking) {
      element.close()
      return
    }
    if (!element.open) element.showModal()
    const field = mode === 'cities' ? search.current : nameInput.current
    field?.focus()
  }, [mode, picking])

  useEffect(() => {
    let active = true
    void getCities().then(
      list => { if (active) setCities(list) },
      () => { if (active) setError('Couldn’t load the city list. Close this window and try again.') },
    )
    return () => { active = false }
  }, [])

  const term = normalizePlace(query)
  const matches = cities?.filter(city => !unavailable.has(city.id) && normalizePlace(city.name + ' ' + city.country).includes(term)) ?? []
  const results = term ? [
    ...matches.filter(city => normalizePlace(city.name) === term),
    ...matches.filter(city => normalizePlace(city.name) !== term && normalizePlace(city.name).startsWith(term)),
    ...matches.filter(city => !normalizePlace(city.name).startsWith(term)),
  ].slice(0, 9) : matches.slice(0, 9)

  const submittingEdit = current?.custom === true
  return (
    <dialog className="city-dialog" ref={dialog} onCancel={event => { event.preventDefault(); onClose() }} aria-labelledby="city-picker-title">
      <div className="dialog-heading">
        <h2 id="city-picker-title">{title}</h2>
        <button className="icon-button" type="button" aria-label="Close stop picker" onClick={onClose}><X size={19} /></button>
      </div>
      <div className="stop-picker-modes" role="group" aria-label="Stop source">
        <button type="button" className="secondary-button" aria-pressed={mode === 'cities'} onClick={() => setMode('cities')}>Search cities</button>
        <button type="button" className="secondary-button" aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>Custom stop</button>
      </div>
      {mode === 'cities' ? <>
        <form className="city-search" onSubmit={event => { event.preventDefault(); if (query.trim() && results[0]) onSelect(results[0]) }}>
          <Search size={18} />
          <input ref={search} type="search" aria-label="Search cities" placeholder="Search by city or country" value={query} onChange={event => setQuery(event.target.value)} />
        </form>
        <div className="city-results" aria-label="Matching cities">
          {results.map(city => (
            <button type="button" key={city.id} onClick={() => onSelect(city)}>
              <span className="stop-flag"><CityFlag city={city} /></span>
              <span><strong>{city.name}</strong><small>{city.country}</small></span>
            </button>
          ))}
          {!results.length && <p role="status">{error || (cities ? 'No cities found. Try another search.' : 'Loading cities…')}</p>}
        </div>
      </> : <form className="custom-stop-form" onSubmit={event => {
        event.preventDefault()
        if (name.trim()) onCustom(name, [Number(longitude), Number(latitude)])
      }}>
        <label>Stop name<input ref={nameInput} value={name} maxLength={customStopNameLimit} required
          placeholder="e.g. Angkor Wat" onChange={event => setName(event.target.value)} /></label>
        <div className="stop-coordinate-fields">
          <label>Latitude<input type="number" step="any" min={-90} max={90} value={latitude} required
            onChange={event => setLatitude(event.target.value)} placeholder="13.4125" /></label>
          <label>Longitude<input type="number" step="any" min={-180} max={180} value={longitude} required
            onChange={event => setLongitude(event.target.value)} placeholder="103.8670" /></label>
        </div>
        <div className="stop-coordinate-actions">
          <button className="secondary-button" type="button" disabled={!mapReady} onClick={() => {
            dialog.current?.close()
            onPickMap(name)
          }}>Pick on map</button>
          <button className="secondary-button save-custom-stop" type="submit" disabled={!name.trim()}>
            {submittingEdit ? 'Save stop' : 'Use coordinates'}
          </button>
        </div>
      </form>}
    </dialog>
  )
}
