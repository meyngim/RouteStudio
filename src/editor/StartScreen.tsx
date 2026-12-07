import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, ArrowRight, AudioLines, Copy, FolderOpen, Globe2, Hexagon, Map as MapIcon, MapPin, MoveUpRight, Plane, Radar, Route, Search, Sparkles, Trash2, X } from 'lucide-react'
import { getCities, normalizePlace } from '../map/geography'
import { presetStyles, mapStylePresets, type MapStyle } from '../mapStyle'
import { durationLimits, formats, mapViews, phnomPenh, presets, tokyo, type City, type Format, type Project } from '../project'
import { buildTemplateProject, storyTemplates, type StoryTemplate, type TemplateId } from '../templates'
import { CityFlag } from './CityPicker'
import type { CustomTemplate } from './state/customTemplates'
import type { RecentProject } from './state/recentProjects'

const templateIcons: Record<TemplateId, React.ReactNode> = {
  reveal: <MapPin size={18} />,
  earth: <Globe2 size={18} />,
  flight: <Plane size={18} />,
  journey: <Route size={18} />,
  incident: <AlertTriangle size={18} />,
  offensive: <MoveUpRight size={18} />,
  frontline: <Hexagon size={18} />,
  range: <Radar size={18} />,
}

const quickCityIds = new Set([
  'phnom-penh', 'tokyo', 'seoul', 'bangkok', 'singapore', 'taipei', 'london', 'new-york', 'kyiv', 'paris',
])

function formatDate(timestamp: number) {
  try {
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(timestamp)
  } catch {
    return ''
  }
}

export function StartScreen({
  recents, customTemplates, onClose, onOpenFile, onOpenRecent, onDuplicateRecent, onDeleteRecent, onOpenCustomTemplate, onDeleteCustomTemplate, onCreateProject,
}: {
  recents: RecentProject[]
  customTemplates: CustomTemplate[]
  onClose: () => void
  onOpenFile: () => void
  onOpenRecent: (entry: RecentProject) => void
  onDuplicateRecent: (entry: RecentProject) => void
  onDeleteRecent: (id: string) => void
  onOpenCustomTemplate: (entry: CustomTemplate) => void
  onDeleteCustomTemplate: (id: string) => void
  onCreateProject: (project: Project, voiceoverFile?: File) => void
}) {
  const [template, setTemplate] = useState<StoryTemplate | null>(null)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [places, setPlaces] = useState<City[]>([])
  const [view, setView] = useState<Project['view']>('globe')
  const [mapStyle, setMapStyle] = useState<MapStyle>(mapStylePresets.cinematic)
  const [format, setFormat] = useState<Format>('landscape')
  const [durationSeconds, setDurationSeconds] = useState(8)
  const [headline, setHeadline] = useState('')
  const [voiceoverFile, setVoiceoverFile] = useState<File>()
  const [voiceoverNote, setVoiceoverNote] = useState('')
  const [cities, setCities] = useState<City[]>()
  const [cityError, setCityError] = useState('')
  const [query, setQuery] = useState('')
  const audioInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    void getCities().then(
      list => { if (active) setCities(list) },
      () => { if (active) setCityError('Couldn’t load the city list.') },
    )
    return () => { active = false }
  }, [])

  function pickTemplate(next: StoryTemplate) {
    setTemplate(next)
    setStep(1)
    setView(next.defaultView)
    setMapStyle(mapStylePresets[next.defaultStyleId])
    setDurationSeconds(next.defaultDuration)
    setHeadline('')
    setVoiceoverFile(undefined)
    setVoiceoverNote('')
    setQuery('')
    setPlaces(next.maxStops === 1 ? [] : [])
  }

  function addPlace(city: City) {
    if (!template) return
    setPlaces(current => {
      if (current.some(item => item.id === city.id)) return current
      if (current.length >= template.maxStops) {
        return [...current.slice(0, template.maxStops - 1), city]
      }
      return [...current, city]
    })
  }

  function removePlace(id: string) {
    setPlaces(current => current.filter(item => item.id !== id))
  }

  async function matchVoiceover(file: File) {
    setVoiceoverNote('Reading audio duration…')
    try {
      const Context = window.AudioContext
      const context = new Context()
      try {
        const decoded = await context.decodeAudioData(await file.arrayBuffer())
        const maxSec = template?.id === 'reveal' || template?.id === 'incident' ? durationLimits.max : 60
        const matched = Math.max(durationLimits.min, Math.min(maxSec, Math.ceil(decoded.duration)))
        setDurationSeconds(matched)
        setVoiceoverFile(file)
        setVoiceoverNote(`${file.name} (${decoded.duration.toFixed(1)}s → ${matched}s clip)`)
      } finally {
        void context.close()
      }
    } catch {
      setVoiceoverFile(undefined)
      setVoiceoverNote('Could not read audio duration. Choose duration manually.')
    }
  }

  function finish() {
    if (!template || places.length < template.minStops) return
    const project = buildTemplateProject(template.id, places, {
      view, mapStyle, format, durationSeconds, headline,
    })
    onCreateProject(project, voiceoverFile)
  }

  const term = normalizePlace(query)
  const selectedIds = new Set(places.map(place => place.id))
  const availableCities = (cities ?? [phnomPenh, tokyo]).filter(city => !selectedIds.has(city.id))
  const filteredCities = term
    ? availableCities.filter(city => normalizePlace(city.name + ' ' + city.country).includes(term)).slice(0, 10)
    : [
        ...availableCities.filter(city => quickCityIds.has(city.id)),
        ...availableCities.filter(city => !quickCityIds.has(city.id)),
      ].slice(0, 8)

  const fixedReveal = template?.id === 'reveal' || template?.id === 'incident'
  const durationOptions = fixedReveal ? [6, 8, 10, 12, 14, 16] : [6, 8, 10, 12, 15, 20]

  return (
    <div className="modal-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <dialog open className="start-dialog" aria-labelledby="start-dialog-title">
        <div className="dialog-head start-head">
          <div>
            <h2 id="start-dialog-title">{template ? template.label : 'Start a map animation'}</h2>
            <p className="start-subtitle">
              {template ? 'Quick setup — everything stays editable in the studio.' : 'Pick a story template or reopen a recent project.'}
            </p>
          </div>
          <div className="start-head-actions">
            {!template && (
              <button type="button" className="secondary-button" onClick={onOpenFile}>
                <FolderOpen size={14} /> Open .route.json
              </button>
            )}
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={16} /></button>
          </div>
        </div>

        {!template ? (
          <div className="start-body">
            <section className="start-section">
              <h3>Story templates</h3>
              <div className="template-grid">
                {storyTemplates.map(item => (
                  <button key={item.id} type="button" className="template-card" onClick={() => pickTemplate(item)}>
                    <span className="template-icon">{templateIcons[item.id]}</span>
                    <span className="template-copy">
                      <strong>{item.label}</strong>
                      <small>{item.tagline}</small>
                    </span>
                    <span className="template-badge">
                      {item.minStops === item.maxStops ? `${item.minStops} ${item.minStops === 1 ? 'place' : 'places'}` : `${item.minStops}–${item.maxStops} places`}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {customTemplates.length > 0 && (
              <section className="start-section">
                <h3>Saved templates</h3>
                <div className="recent-grid">
                  {customTemplates.map(entry => (
                    <div key={entry.id} className="recent-card">
                      <button type="button" className="recent-open" onClick={() => onOpenCustomTemplate(entry)}>
                        <strong>{entry.name}</strong>
                        <small>{presets[entry.project.preset].label} · {mapViews[entry.project.view]} · {formats[entry.project.format].label}</small>
                        <span>{formatDate(entry.savedAt)}</span>
                      </button>
                      <div className="recent-actions">
                        <button type="button" className="icon-button" title="Delete template" aria-label={'Delete template ' + entry.name}
                          onClick={() => onDeleteCustomTemplate(entry.id)}><Trash2 size={13} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="start-section">
              <h3>Recent projects</h3>
              {recents.length > 0 ? (
                <div className="recent-grid">
                  {recents.map(entry => (
                    <div key={entry.id} className="recent-card">
                      <button type="button" className="recent-open" onClick={() => onOpenRecent(entry)}>
                        <strong>{entry.name}</strong>
                        <small>{presets[entry.preset].label} · {mapViews[entry.view]} · {formats[entry.format].label}</small>
                        <span>{formatDate(entry.updatedAt)}</span>
                      </button>
                      <div className="recent-actions">
                        <button type="button" className="icon-button" title="Duplicate project" aria-label={'Duplicate ' + entry.name}
                          onClick={() => onDuplicateRecent(entry)}><Copy size={13} /></button>
                        <button type="button" className="icon-button" title="Remove from recents" aria-label={'Remove ' + entry.name}
                          onClick={() => onDeleteRecent(entry.id)}><Trash2 size={13} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="layer-hint">No recent projects saved in this browser yet. Create one from a template above.</p>
              )}
            </section>
          </div>
        ) : (
          <div className="wizard-body">
            <div className="wizard-top">
              <button type="button" className="secondary-button" onClick={() => setTemplate(null)}>
                <ArrowLeft size={13} /> Templates
              </button>
              <div className="wizard-stepper" role="tablist" aria-label="Setup steps">
                <button type="button" role="tab" aria-selected={step === 1} onClick={() => setStep(1)}>1. Places</button>
                <button type="button" role="tab" aria-selected={step === 2} disabled={places.length < template.minStops} onClick={() => setStep(2)}>2. Look</button>
                <button type="button" role="tab" aria-selected={step === 3} disabled={places.length < template.minStops} onClick={() => setStep(3)}>3. Length</button>
              </div>
            </div>

            {step === 1 && (
              <div className="wizard-step">
                <div className="wizard-places">
                  <div className="wizard-selected">
                    <h4>Selected ({places.length}/{template.maxStops})</h4>
                    {places.length === 0 ? (
                      <p className="layer-hint">Pick {template.minStops === 1 ? 'a place' : `${template.minStops}–${template.maxStops} places`} from the list.</p>
                    ) : (
                      <ol className="wizard-place-list">
                        {places.map((city, index) => (
                          <li key={city.id}>
                            <span className="wizard-place-num">{index + 1}</span>
                            <span className="layer-flag"><CityFlag city={city} /></span>
                            <span className="layer-label"><strong>{city.name}</strong><small>{city.country}</small></span>
                            <button type="button" className="icon-button" aria-label={'Remove ' + city.name} onClick={() => removePlace(city.id)}>
                              <X size={13} />
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>

                  <div className="wizard-search">
                    <div className="city-search wizard-search-box">
                      <Search size={15} />
                      <input type="search" aria-label="Search places" placeholder="Search city or country…"
                        value={query} onChange={event => setQuery(event.target.value)} autoFocus />
                    </div>
                    {cityError && <p className="layer-hint" role="alert">{cityError}</p>}
                    <div className="wizard-city-results">
                      {filteredCities.map(city => (
                        <button key={city.id} type="button" className="wizard-city-item" onClick={() => addPlace(city)}>
                          <span className="layer-flag"><CityFlag city={city} /></span>
                          <span className="layer-label"><strong>{city.name}</strong><small>{city.country}</small></span>
                        </button>
                      ))}
                      {!filteredCities.length && !cityError && (
                        <p className="layer-hint">{cities ? 'No matching cities found.' : 'Loading cities…'}</p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="wizard-footer">
                  <span className="layer-hint">
                    {places.length < template.minStops
                      ? `Select at least ${template.minStops} ${template.minStops === 1 ? 'place' : 'places'} to continue.`
                      : 'Ready for look settings.'}
                  </span>
                  <button type="button" className="export-button" disabled={places.length < template.minStops} onClick={() => setStep(2)}>
                    Next: Look <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="wizard-step">
                <div className="wizard-look">
                  <div className="wizard-field-group">
                    <label>Map view</label>
                    <div className="topbar-view" role="group" aria-label="Map view">
                      {(Object.keys(mapViews) as Project['view'][]).map(item => (
                        <button key={item} type="button" className="topbar-pill" aria-pressed={view === item} onClick={() => setView(item)}>
                          {item === 'globe' ? <Globe2 size={14} /> : <MapIcon size={14} />}
                          <span>{mapViews[item]}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="wizard-field-group">
                    <label>Map style</label>
                    <div className="style-card-grid">
                      {presetStyles.map(style => (
                        <button key={style.name} type="button" className="style-card"
                          aria-pressed={mapStyle.name === style.name} onClick={() => setMapStyle(style)}>
                          <span className="style-swatches">
                            <i style={{ background: style.water }} />
                            <i style={{ background: style.land }} />
                            <i style={{ background: style.border }} />
                          </span>
                          <strong>{style.name}</strong>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="wizard-field-group">
                    <label>Aspect ratio</label>
                    <div className="duration-pills" role="group" aria-label="Aspect ratio">
                      {(Object.keys(formats) as Format[]).map(key => (
                        <button key={key} type="button" className="secondary-button" aria-pressed={format === key} onClick={() => setFormat(key)}>
                          {formats[key].label} · {formats[key].name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="wizard-footer">
                  <button type="button" className="secondary-button" onClick={() => setStep(1)}>
                    <ArrowLeft size={14} /> Back
                  </button>
                  <button type="button" className="export-button" onClick={() => setStep(3)}>
                    Next: Length <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="wizard-step">
                <div className="wizard-look">
                  <div className="wizard-field-group">
                    <label>Clip length (seconds)</label>
                    <div className="duration-pills">
                      {durationOptions.map(sec => (
                        <button key={sec} type="button" className="secondary-button" aria-pressed={durationSeconds === sec}
                          onClick={() => setDurationSeconds(sec)}>
                          {sec}s
                        </button>
                      ))}
                      <input type="number" className="duration-custom-input" min={durationLimits.min}
                        max={fixedReveal ? durationLimits.max : 60} value={durationSeconds}
                        aria-label="Custom duration in seconds"
                        onChange={event => {
                          const value = Number(event.target.value)
                          if (Number.isFinite(value)) setDurationSeconds(Math.max(durationLimits.min, Math.min(fixedReveal ? durationLimits.max : 60, Math.round(value))))
                        }} />
                    </div>
                  </div>

                  <div className="wizard-field-group">
                    <label>Voiceover sync (optional)</label>
                    <div className="wizard-voiceover-row">
                      <button type="button" className="secondary-button" onClick={() => audioInput.current?.click()}>
                        <AudioLines size={14} /> Match voiceover file
                      </button>
                      {voiceoverNote && <span className="layer-hint">{voiceoverNote}</span>}
                      <input ref={audioInput} hidden type="file" accept="audio/*,.wav,.mp3,.m4a"
                        onChange={event => {
                          const file = event.currentTarget.files?.[0]
                          event.currentTarget.value = ''
                          if (file) void matchVoiceover(file)
                        }} />
                    </div>
                  </div>

                  <div className="wizard-field-group">
                    <label htmlFor="wizard-headline">Map callout / headline (optional)</label>
                    <input id="wizard-headline" type="text" maxLength={140} value={headline}
                      placeholder={template.id === 'incident' ? 'e.g. Strike reported near city center' : 'e.g. Route overview'}
                      onChange={event => setHeadline(event.target.value)} />
                  </div>
                </div>

                <div className="wizard-footer">
                  <button type="button" className="secondary-button" onClick={() => setStep(2)}>
                    <ArrowLeft size={14} /> Back
                  </button>
                  <button type="button" className="export-button" onClick={finish}>
                    <Sparkles size={14} /> Create project
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </dialog>
    </div>
  )
}
