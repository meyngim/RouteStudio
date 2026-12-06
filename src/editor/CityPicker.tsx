import { useEffect, useRef, useState } from 'react'
import { MapPin, Search, X } from 'lucide-react'
import { assetUrl, flagUrl, phnomPenh, tokyo, type City } from '../project'

let catalog: Promise<City[]> | undefined
function getCities() {
  catalog ??= fetch(assetUrl('maps/cities.json')).then(async response => {
    if (!response.ok) throw new Error('City search could not load.')
    return [phnomPenh, tokyo, ...await response.json() as City[]]
  }).catch(error => {
    catalog = undefined
    throw error
  })
  return catalog
}

function normalize(text: string) {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().trim()
}

export function CityFlag({ city }: { city: City }) {
  const [failed, setFailed] = useState(false)
  const src = flagUrl(city)
  return src && !failed
    ? <img src={src} width={24} height={24} alt="" onError={() => setFailed(true)} />
    : <MapPin size={16} />
}

export function CityPicker({ title, unavailable, onSelect, onClose }: {
  title: string, unavailable: Set<string>, onSelect: (city: City) => void, onClose: () => void,
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [cities, setCities] = useState<City[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    dialog.current!.showModal()
    search.current!.focus()
    let active = true
    void getCities().then(
      list => { if (active) setCities(list) },
      () => { if (active) setError('Couldn’t load the city list. Close this window and try again.') },
    )
    return () => { active = false }
  }, [])

  const term = normalize(query)
  const matches = cities?.filter(city => !unavailable.has(city.id) && normalize(city.name + ' ' + city.country).includes(term)) ?? []
  const results = term ? [
    ...matches.filter(city => normalize(city.name) === term),
    ...matches.filter(city => normalize(city.name) !== term && normalize(city.name).startsWith(term)),
    ...matches.filter(city => !normalize(city.name).startsWith(term)),
  ].slice(0, 9) : matches.slice(0, 9)

  return (
    <dialog className="city-dialog" ref={dialog} onCancel={event => { event.preventDefault(); onClose() }} aria-labelledby="city-picker-title">
      <div className="dialog-heading">
        <h2 id="city-picker-title">{title}</h2>
        <button className="icon-button" type="button" aria-label="Close city search" onClick={onClose}><X size={19} /></button>
      </div>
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
    </dialog>
  )
}
