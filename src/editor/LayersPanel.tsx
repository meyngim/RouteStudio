import { useState } from 'react'
import { ArrowUpDown, AudioLines, ChevronDown, ChevronRight, Crosshair, FileUp, Flag, Globe2, Hexagon, Image, Layers3, MapPin, MoveUpRight, Navigation, PanelBottom, Plus, Radar, Route, Shield, SlidersHorizontal, Trash2, Type, Video } from 'lucide-react'
import { cameraPresets, shotRange } from '../cameraTrack'
import { resolveTrigger } from '../effects'
import { arrowRange, overlayKinds, overlayLabel, overlayRange, strikeRange } from '../newsLayers'
import { rangeRingRange, unitRange, unitSymbolRegistry, zoneRange } from '../newsPack2'
import { activeStops, fps, maxStops, type Project } from '../project'
import { automaticTravelLeadIn, frameCount, routeTimeline, timecode } from '../timeline'
import { CityFlag } from './CityPicker'
import { StopOrder, type StopOrderControls } from './StopOrder'
import type { Selection } from './state/selection'

function LayerGroup({ title, icon, count, action, defaultOpen = true, children }: {
  title: string
  icon: React.ReactNode
  count?: number
  action?: React.ReactNode
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="layer-group">
      <div className="layer-group-header">
        <button type="button" className="layer-group-toggle" aria-expanded={open} onClick={() => setOpen(v => !v)}>
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          {icon}
          <span>{title}</span>
          {count !== undefined && count > 0 && <small className="layer-count">{count}</small>}
        </button>
        {action && <div className="layer-group-actions">{action}</div>}
      </div>
      {open && <div className="layer-group-body">{children}</div>}
    </div>
  )
}

export function LayersPanel({
  project, busy, ready, selection, narrationName, order,
  onSelect, onPickStop, onRemoveStop, onAddCountry, onAddArea, onAddText, onAddImage, onAddMotion, onAddArrow, onAddStrike, onAddOverlay, onAddZone, onAddRange, onAddUnit, onImportGeo, onImportVoiceover,
}: {
  project: Project
  busy: boolean
  ready: boolean
  selection: Selection
  narrationName?: string
  order: StopOrderControls
  onSelect: (next: Selection, frame?: number) => void
  onPickStop: (index: number) => void
  onRemoveStop: (index: number) => void
  onAddCountry: () => void
  onAddArea: () => void
  onAddText: () => void
  onAddImage: () => void
  onAddMotion: () => void
  onAddArrow: () => void
  onAddStrike: () => void
  onAddOverlay: () => void
  onAddZone: () => void
  onAddRange: () => void
  onAddUnit: () => void
  onImportGeo: () => void
  onImportVoiceover: () => void
}) {
  const stops = activeStops(project)
  const timeline = routeTimeline(project)
  const frames = frameCount(project)
  const [ordering, setOrdering] = useState(false)
  const canOrder = stops.length > 1

  const countries = Object.keys(project.effects.countries)
  const areas = Object.entries(project.land)
  const shots = timeline?.shots ?? []
  const cues = timeline?.cues ?? []
  const overlayCount = project.annotations.length + project.images.length + project.illustrations.length
  const newsCount = project.arrows.length + project.strikes.length + project.overlays.length
    + project.zones.length + project.rangeRings.length + project.units.length
  const effectCount = countries.length + areas.length

  const isSelected = (kind: NonNullable<Selection>['kind'], id: string) =>
    selection?.kind === kind && selection.id === id

  return (
    <aside className="layers-panel" id="project-panel" aria-label="Layers">
      <div className="panel-bar layers-header">
        <h2>Layers</h2>
        <button type="button" className="layer-scene-btn" data-active={selection === undefined || undefined}
          title="Edit scene settings" onClick={() => onSelect(undefined)}>
          <SlidersHorizontal size={13} /> Scene
        </button>
      </div>
      <fieldset disabled={busy} className="inspector-fields layers-scroll">
        <LayerGroup title={project.preset === 'reveal' ? 'Location' : 'Places'} icon={<MapPin size={13} />} count={stops.length}
          action={<>
            {canOrder && (
              <button type="button" className="icon-button layer-action-btn" aria-pressed={ordering}
                title={ordering ? 'Done reordering' : 'Reorder stops'} aria-label={ordering ? 'Done reordering' : 'Reorder stops'}
                onClick={() => setOrdering(v => !v)}>
                <ArrowUpDown size={13} />
              </button>
            )}
            {!ordering && stops.length < maxStops && (
              <button type="button" className="icon-button layer-action-btn" title="Add place / stop" aria-label="Add place or stop"
                onClick={() => onPickStop(project.preset === 'reveal' ? 1 : project.stops.length)}>
                <Plus size={14} />
              </button>
            )}
          </>}>
          {canOrder && ordering ? (
            <div className="layers-order-wrap">
              <StopOrder stops={stops} controls={order} />
            </div>
          ) : (
            <div className="layer-list">
              {stops.map((city, index) => {
                const actual = project.preset === 'flight' && index === 1 ? project.stops.length - 1 : index
                const frame = project.preset === 'reveal' ? frames - 1
                  : resolveTrigger(project, { kind: 'arrival', id: city.id }) ?? 0
                return (
                  <div key={city.id} className="layer-row" data-selected={isSelected('stop', city.id) || undefined}>
                    <button type="button" className="layer-row-btn" onClick={() => onSelect({ kind: 'stop', id: city.id }, frame)}>
                      <span className="layer-flag"><CityFlag city={city} /></span>
                      <span className="layer-label">
                        <strong>{city.name}</strong>
                        <small>{city.custom ? city.latitude.toFixed(2) + '°, ' + city.longitude.toFixed(2) + '°' : city.country}</small>
                      </span>
                    </button>
                    {stops.length > 2 && (
                      <button type="button" className="icon-button layer-row-remove" aria-label={'Remove ' + city.name}
                        title={'Remove ' + city.name} onClick={() => onRemoveStop(actual)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                )
              })}
              {stops.length < maxStops && (
                <button type="button" className="secondary-button layers-add-stop-btn"
                  onClick={() => onPickStop(project.preset === 'reveal' ? 1 : project.stops.length)}>
                  <Plus size={13} /> Add stop
                </button>
              )}
            </div>
          )}
        </LayerGroup>

        {project.preset !== 'reveal' && (
          <LayerGroup title="Routes" icon={<Route size={13} />} count={stops.length - 1}
            action={<button type="button" className="icon-button layer-action-btn" title="Route timing & cues"
              aria-label="Route timing and cues" onClick={() => onSelect({ kind: 'route', id: 'route' })}>
              <SlidersHorizontal size={13} />
            </button>}>
            <div className="layer-list">
              {stops.slice(1).map((city, index) => {
                const leg = timeline?.legs[index]
                const departure = leg?.departure ?? (index === 0 ? Math.floor(frames * automaticTravelLeadIn) + 1
                  : resolveTrigger(project, { kind: 'arrival', id: stops[index].id }) ?? 0)
                const arrival = leg?.arrival ?? resolveTrigger(project, { kind: 'arrival', id: city.id }) ?? frames
                return (
                  <div key={stops[index].id + '>' + city.id} className="layer-row"
                    data-selected={isSelected('leg', String(index)) || undefined}>
                    <button type="button" className="layer-row-btn" onClick={() => onSelect({ kind: 'leg', id: String(index) }, Math.round((departure + arrival) / 2))}>
                      <Route size={13} className="layer-row-icon" />
                      <span className="layer-label"><strong>{stops[index].name} → {city.name}</strong></span>
                      <span className="layer-badge">{timecode(arrival - departure)}</span>
                    </button>
                  </div>
                )
              })}
            </div>
          </LayerGroup>
        )}

        {project.preset !== 'reveal' && (
          <LayerGroup title="Camera" icon={<Video size={13} />} count={shots.length}
            action={<button type="button" className="icon-button layer-action-btn" title="Add camera move"
              aria-label="Add camera move" onClick={() => onSelect({ kind: 'shot', id: 'new' })}>
              <Plus size={14} />
            </button>}>
            {shots.length > 0 ? (
              <div className="layer-list">
                {shots.map(shot => {
                  const range = shotRange(shot, cues)
                  return (
                    <div key={shot.id} className="layer-row" data-selected={isSelected('shot', shot.id) || undefined}>
                      <button type="button" className="layer-row-btn" onClick={() => onSelect({ kind: 'shot', id: shot.id }, range.start)}>
                        <Video size={13} className="layer-row-icon" />
                        <span className="layer-label"><strong>{cameraPresets[shot.preset]}</strong></span>
                        <span className="layer-badge">{timecode(range.start)}</span>
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="layer-hint">Auto camera · <button type="button" className="link-btn" onClick={() => onSelect({ kind: 'shot', id: 'new' })}>Add keyframe move</button></p>
            )}
          </LayerGroup>
        )}

        <LayerGroup title="Effects" icon={<Flag size={13} />} count={effectCount} defaultOpen={effectCount > 0}
          action={<>
            <button type="button" className="icon-button layer-action-btn" title="Add country effect" aria-label="Add country effect"
              onClick={onAddCountry}><Flag size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" title="Add raised land" aria-label="Add raised land"
              onClick={onAddArea}><Layers3 size={13} /></button>
          </>}>
          {effectCount > 0 ? (
            <div className="layer-list">
              {countries.map(code => {
                const match = stops.find(s => s.code === code)
                const at = resolveTrigger(project, project.effects.countries[code].trigger)
                return (
                  <div key={'c:' + code} className="layer-row" data-selected={isSelected('country', code) || undefined}>
                    <button type="button" className="layer-row-btn" onClick={() => onSelect({ kind: 'country', id: code }, at)}>
                      <Globe2 size={13} className="layer-row-icon" />
                      <span className="layer-label"><strong>{match?.country ?? code}</strong><small>Country effect</small></span>
                    </button>
                  </div>
                )
              })}
              {areas.map(([id, style]) => {
                const match = stops.find(s => s.code === id)
                const at = resolveTrigger(project, style.trigger)
                return (
                  <div key={'a:' + id} className="layer-row" data-selected={isSelected('area', id) || undefined}>
                    <button type="button" className="layer-row-btn" onClick={() => onSelect({ kind: 'area', id }, at)}>
                      <Layers3 size={13} className="layer-row-icon" />
                      <span className="layer-label"><strong>{style.outline?.name ?? match?.country ?? id}</strong><small>Raised land</small></span>
                    </button>
                  </div>
                )
              })}
              {stops.length < maxStops && (
                <button type="button" className="secondary-button layers-add-stop-btn"
                  onClick={() => onPickStop(project.preset === 'reveal' ? 1 : project.stops.length)}>
                  <Plus size={13} /> Add stop
                </button>
              )}
            </div>
          ) : (
            <p className="layer-hint">No country or raised-land effects yet.</p>
          )}
        </LayerGroup>

        <LayerGroup title="Overlays" icon={<Type size={13} />} count={overlayCount} defaultOpen={overlayCount > 0}
          action={<>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Add map text" aria-label="Add map text"
              onClick={onAddText}><Type size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" title="Add image" aria-label="Add image"
              onClick={onAddImage}><Image size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Draw motion path" aria-label="Draw motion path"
              onClick={onAddMotion}><Navigation size={13} /></button>
          </>}>
          {overlayCount > 0 ? (
            <div className="layer-list">
              {project.annotations.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('annotation', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'annotation', id: item.id }, resolveTrigger(project, item.start))}>
                    <Type size={13} className="layer-row-icon" />
                    <span className="layer-label"><strong>{item.text}</strong><small>Map text</small></span>
                  </button>
                </div>
              ))}
              {project.images.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('image', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'image', id: item.id }, resolveTrigger(project, item.start))}>
                    <Image size={13} className="layer-row-icon" />
                    <span className="layer-label"><strong>{item.name}</strong><small>Image</small></span>
                  </button>
                </div>
              ))}
              {project.illustrations.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('motion', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'motion', id: item.id }, resolveTrigger(project, item.start))}>
                    <Navigation size={13} className="layer-row-icon" />
                    <span className="layer-label"><strong>{item.name}</strong><small>{item.art}</small></span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="layer-hint">Add text, images, or moving symbols from the toolbar.</p>
          )}
        </LayerGroup>

        <LayerGroup title="News" icon={<Crosshair size={13} />} count={newsCount} defaultOpen={newsCount > 0}
          action={<>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Draw advance arrow" aria-label="Draw advance arrow"
              onClick={onAddArrow}><MoveUpRight size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Place strike markers" aria-label="Place strike markers"
              onClick={onAddStrike}><Crosshair size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Draw control zone" aria-label="Draw control zone"
              onClick={onAddZone}><Hexagon size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Place range ring" aria-label="Place range ring"
              onClick={onAddRange}><Radar size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" disabled={!ready} title="Place unit symbol" aria-label="Place unit symbol"
              onClick={onAddUnit}><Shield size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" title="Add broadcast overlay" aria-label="Add broadcast overlay"
              onClick={onAddOverlay}><PanelBottom size={13} /></button>
            <button type="button" className="icon-button layer-action-btn" title="Import GeoJSON / KML / CSV" aria-label="Import GeoJSON, KML, or CSV"
              onClick={onImportGeo}><FileUp size={13} /></button>
          </>}>
          {newsCount > 0 ? (
            <div className="layer-list">
              {project.zones.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('zone', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'zone', id: item.id }, zoneRange(project, item)?.start)}>
                    <Hexagon size={13} className="layer-row-icon" style={{ color: item.border }} />
                    <span className="layer-label"><strong>{item.name}</strong><small>{item.morphRing ? 'Morph zone' : 'Control zone'}</small></span>
                  </button>
                </div>
              ))}
              {project.rangeRings.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('range', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'range', id: item.id }, rangeRingRange(project, item)?.start)}>
                    <Radar size={13} className="layer-row-icon" style={{ color: item.color }} />
                    <span className="layer-label"><strong>{item.name}</strong><small>{item.radiusKm} km range</small></span>
                  </button>
                </div>
              ))}
              {project.units.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('unit', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'unit', id: item.id }, unitRange(project, item)?.start)}>
                    <Shield size={13} className="layer-row-icon" />
                    <span className="layer-label"><strong>{item.name}</strong><small>{unitSymbolRegistry[item.symbol].label}</small></span>
                  </button>
                </div>
              ))}
              {project.arrows.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('arrow', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'arrow', id: item.id }, arrowRange(project, item)?.drawEnd)}>
                    <MoveUpRight size={13} className="layer-row-icon" style={{ color: item.color }} />
                    <span className="layer-label"><strong>{item.name}</strong><small>Advance arrow</small></span>
                  </button>
                </div>
              ))}
              {project.strikes.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('strike', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'strike', id: item.id }, strikeRange(project, item)?.start)}>
                    <Crosshair size={13} className="layer-row-icon" style={{ color: item.color }} />
                    <span className="layer-label"><strong>{item.name}</strong><small>{item.points.length} {item.points.length === 1 ? 'strike' : 'strikes'}</small></span>
                  </button>
                </div>
              ))}
              {project.overlays.map(item => (
                <div key={item.id} className="layer-row" data-selected={isSelected('overlay', item.id) || undefined}>
                  <button type="button" className="layer-row-btn"
                    onClick={() => onSelect({ kind: 'overlay', id: item.id }, overlayRange(project, item)?.start)}>
                    <PanelBottom size={13} className="layer-row-icon" style={{ color: item.accent }} />
                    <span className="layer-label"><strong>{overlayLabel(item)}</strong><small>{overlayKinds[item.kind]}</small></span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="layer-hint">Add arrows, strike markers, lower thirds, dates, or legends.</p>
          )}
        </LayerGroup>

        <LayerGroup title="Audio" icon={<AudioLines size={13} />} count={narrationName ? 1 : 0} defaultOpen={Boolean(narrationName)}
          action={<button type="button" className="icon-button layer-action-btn" title="Import voiceover" aria-label="Import voiceover"
            onClick={onImportVoiceover}><Plus size={14} /></button>}>
          {narrationName ? (
            <div className="layer-row" data-selected={selection?.kind === 'voiceover' || undefined}>
              <button type="button" className="layer-row-btn" onClick={() => onSelect({ kind: 'voiceover', id: 'voiceover' })}>
                <AudioLines size={13} className="layer-row-icon" />
                <span className="layer-label"><strong>{narrationName}</strong><small>{Math.round(project.narrationStart / fps)}s offset</small></span>
              </button>
            </div>
          ) : (
            <p className="layer-hint">No voiceover · <button type="button" className="link-btn" onClick={onImportVoiceover}>Import audio</button></p>
          )}
        </LayerGroup>
      </fieldset>
    </aside>
  )
}
