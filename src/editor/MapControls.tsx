import { useEffect, useState } from 'react'
import { Globe2, Map } from 'lucide-react'
import { geographicLayers, labelModes, labelOverrideLimit, mapViews, type GeographySettings, type Project } from '../project'
import { getGeography, normalizePlace, type GeographicLabel } from '../map/geography'

export function MapControls({ project, onChange, onlyOverrides = false }: {
  project: Project, onChange: (next: Partial<Project>) => void, onlyOverrides?: boolean,
}) {
  const { geography } = project
  const [editing, setEditing] = useState(false)
  const [catalog, setCatalog] = useState<GeographicLabel[]>()
  const [loadingError, setLoadingError] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!editing) return
    let active = true
    setLoadingError('')
    void getGeography().then(
      data => { if (active) setCatalog(data.labels) },
      () => { if (active) setLoadingError('Labels could not load. Close and reopen this section to retry.') },
    )
    return () => { active = false }
  }, [editing])

  const term = normalizePlace(query)
  const results = catalog && (term
    ? catalog.filter(label => normalizePlace(label.name + ' ' + label.detail).includes(term))
      .sort((a, b) => Number(normalizePlace(b.name) === term) - Number(normalizePlace(a.name) === term)).slice(0, 10)
    : catalog.filter(label => Object.hasOwn(geography.labels, label.id)))

  function setMode(id: string, mode: GeographySettings['labels'][string] | '') {
    const labels = { ...geography.labels }
    if (mode) {
      if (!Object.hasOwn(labels, id) && Object.keys(labels).length >= labelOverrideLimit) return
      labels[id] = mode
    } else {
      delete labels[id]
    }
    onChange({ geography: { ...geography, labels } })
  }

  return (
    <div className="control-section map-controls">
      {!onlyOverrides && <>
        <h2><Map size={16} /> Map</h2>
        <div className="format map-view" role="group" aria-label="Map view">
          {(Object.keys(mapViews) as Project['view'][]).map(view => {
            const Icon = view === 'globe' ? Globe2 : Map
            return <button key={view} type="button" aria-pressed={project.view === view} onClick={() => { if (view !== project.view) onChange({ view }) }}>
              <Icon size={16} /> {mapViews[view]}
            </button>
          })}
        </div>
        <div role="group" className="geographic-layers" aria-label="Geographic layers">
          {(Object.keys(geographicLayers) as (keyof typeof geographicLayers)[]).map(layer =>
            <label key={layer}><input type="checkbox" checked={geography[layer]}
              onChange={event => onChange({ geography: { ...geography, [layer]: event.target.checked } })} />{geographicLayers[layer]}</label>)}
        </div>
        <p className="setting-description">Regional coverage follows the bundled Natural Earth data for Cambodia and Japan.</p>
      </>}
      <details className="geographic-editor" onToggle={event => setEditing(event.currentTarget.open)}>
        <summary>Pin or hide individual labels</summary>
        {editing && <div className="geographic-search">
          <input type="search" aria-label="Find a geographic label" placeholder="Search for a place" value={query}
            onChange={event => setQuery(event.target.value)} />
          <p className="setting-description">Pinned names appear at any zoom while in view and get priority after route callouts.</p>
          {Object.keys(geography.labels).length >= labelOverrideLimit &&
            <p role="status">You can pin or hide up to {labelOverrideLimit} names. Set a name to Auto to make room.</p>}
          {!results?.length && <p role="status">{loadingError || (catalog ? (term ? 'No labels found.' : 'Search for a name to customize.') : 'Loading labels…')}</p>}
          {results?.map(label => (
            <label key={label.id} className="geographic-result">
              <span><strong>{label.name}</strong><small>{label.detail}</small></span>
              <select aria-label={label.name + ' label, ' + label.detail} value={geography.labels[label.id] ?? ''}
                onChange={event => setMode(label.id, event.target.value as GeographySettings['labels'][string] | '')}>
                <option value="">Auto</option>
                {Object.entries(labelModes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
          ))}
        </div>}
      </details>
    </div>
  )
}
