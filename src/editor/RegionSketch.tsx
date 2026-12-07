import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { annotationTextLimit, normalizeAnnotationText } from '../annotations'
import { maxPathPoints, pathError, pathNameLimit } from '../illustrations'
import { maxOutlinePoints, outlineError, outlineNameLimit, type LandStyle } from '../land'
import { arrowNameLimit, arrowPathError, maxArrowPoints, maxStrikePoints, strikeNameLimit } from '../newsLayers'
import { maxZonePoints, rangeNameLimit, unitNameLimit, zoneError, zoneNameLimit } from '../newsPack2'
import { maxLegWaypoints, waypointError } from '../routePaths'
import { customStopNameLimit, type City } from '../project'
import type { Coordinate } from '../map/geography'
import { TrackImportControls } from './TrackImportControls'

type Corner = { x?: number, y?: number, coordinates: Coordinate }
type Outline = NonNullable<LandStyle['outline']>
export type RoutePathRequest = { kind: 'route', id: string, name: string, from: City, to: City, index: number, waypoints: Coordinate[], overviewWaypoints?: Coordinate[] }
export type SketchRequest = RoutePathRequest
  | { id: string, name: string, kind?: 'path' | 'annotation' | 'stop' | 'arrow' | 'strike' | 'zone' | 'zoneMorph' | 'range' | 'unit', onSelect?: () => void }

const sketchModes = {
  region: { minimum: 3, maximum: maxOutlinePoints, nameLimit: outlineNameLimit, nameLabel: 'Region name',
    surface: 'Draw region on globe', help: 'Click corners on the globe.', undo: 'Undo corner', save: 'Save outline',
    noun: 'corner', validate: outlineError },
  path: { minimum: 2, maximum: maxPathPoints, nameLimit: pathNameLimit, nameLabel: 'Illustration name',
    surface: 'Draw illustration path', help: 'Click the map in the order you want the illustration to move.',
    undo: 'Undo point', save: 'Save path', noun: 'point', validate: pathError },
  stop: { minimum: 1, maximum: 1, nameLimit: customStopNameLimit, nameLabel: 'Stop name',
    surface: 'Place route stop on map', help: 'Choose where to place the stop.',
    undo: 'Clear point', save: 'Save stop', noun: 'point', validate: undefined },
  route: { minimum: 1, maximum: maxLegWaypoints, nameLimit: 0, nameLabel: '', surface: 'Place route waypoints',
    help: 'Add waypoints in travel order between the two fixed stops.',
    undo: 'Undo waypoint', save: 'Save path', noun: 'waypoint', validate: waypointError },
  annotation: { minimum: 1, maximum: 1, nameLimit: annotationTextLimit, nameLabel: 'Annotation text',
    surface: 'Place annotation anchor', help: 'Choose the map point the annotation should follow.',
    undo: 'Clear anchor', save: 'Save anchor', noun: 'point', validate: undefined },
  arrow: { minimum: 2, maximum: maxArrowPoints, nameLimit: arrowNameLimit, nameLabel: 'Arrow name',
    surface: 'Draw advance arrow', help: 'Click 2 or more points along the advance path.',
    undo: 'Undo point', save: 'Save arrow', noun: 'point', validate: arrowPathError },
  strike: { minimum: 1, maximum: maxStrikePoints, nameLimit: strikeNameLimit, nameLabel: 'Strike label',
    surface: 'Place strike points', help: 'Click one or more impact points on the map.',
    undo: 'Undo point', save: 'Save strikes', noun: 'impact', validate: undefined },
  zone: { minimum: 3, maximum: maxZonePoints, nameLimit: zoneNameLimit, nameLabel: 'Zone name',
    surface: 'Draw control zone', help: 'Click 3 or more corners around the control zone.',
    undo: 'Undo corner', save: 'Save zone', noun: 'corner', validate: zoneError },
  zoneMorph: { minimum: 3, maximum: maxZonePoints, nameLimit: zoneNameLimit, nameLabel: 'Zone name',
    surface: 'Draw end shape (Date B)', help: 'Click 3 or more corners for the morphed end boundary.',
    undo: 'Undo corner', save: 'Save end shape', noun: 'corner', validate: zoneError },
  range: { minimum: 1, maximum: 1, nameLimit: rangeNameLimit, nameLabel: 'Range name',
    surface: 'Place range center', help: 'Click the center point for the range ring.',
    undo: 'Clear center', save: 'Save range ring', noun: 'center', validate: undefined },
  unit: { minimum: 1, maximum: 1, nameLimit: unitNameLimit, nameLabel: 'Unit label',
    surface: 'Place unit symbol', help: 'Click where to place the unit symbol.',
    undo: 'Clear point', save: 'Save unit', noun: 'point', validate: undefined },
} as const

export function RegionSketch({ stage, width, height, scale, request, pick, projectPoint, onFitPath, onSave, onCancel }: {
  stage: HTMLDivElement, width: number, height: number, scale: number, request: SketchRequest,
  pick: (x: number, y: number) => Coordinate | undefined,
  projectPoint?: (point: Coordinate) => { x: number, y: number } | undefined, onFitPath: (waypoints: Coordinate[]) => void,
  onSave: (outline: Outline) => void, onCancel: () => void,
}) {
  const input = useRef<HTMLButtonElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const route = request.kind === 'route' ? request : undefined
  const [corners, setCorners] = useState<Corner[]>(() => route?.waypoints.map(coordinates => ({ coordinates })) ?? [])
  const [selected, setSelected] = useState<number>()
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [cursor, setCursor] = useState({ x: 0.5, y: 0.5 })
  const [name, setName] = useState(request.name)
  const [error, setError] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const [importing, setImporting] = useState(false)
  const ring = corners.map(corner => corner.coordinates)
  const mode = request.kind ?? 'region'
  const settings = sketchModes[mode]
  const clearingRoute = route && (route.waypoints.length > 0 || importNotice) && corners.length === 0
  const issue = corners.length >= settings.minimum ? settings.validate?.(ring) : undefined
  const text = mode === 'annotation' ? normalizeAnnotationText(name) : name.trim()

  useEffect(() => { input.current?.focus() }, [])
  useEffect(() => {
    const context = canvas.current!.getContext('2d')!
    const unit = 1 / Math.max(scale, 0.01)
    context.clearRect(0, 0, width, height)
    const accent = mode === 'arrow' || mode === 'strike' ? '#ff7066' : mode === 'zone' || mode === 'zoneMorph' ? '#f2b84b' : mode === 'range' || mode === 'unit' ? '#9ed4ff' : '#91f3cb'
    context.strokeStyle = accent
    context.lineWidth = 2 * unit
    context.lineJoin = 'round'
    const routePoints = route ? [
      { coordinates: [route.from.longitude, route.from.latitude] as Coordinate },
      ...corners,
      { coordinates: [route.to.longitude, route.to.latitude] as Coordinate },
    ] : corners
    const visible = routePoints.map(point => {
      const projected = route ? projectPoint?.(point.coordinates) : point
      if (projected?.x !== undefined && projected.y !== undefined) return { x: projected.x, y: projected.y }
      return undefined
    })
    if (visible.length) {
      if (mode === 'strike') {
        visible.forEach(point => {
          if (!point || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return
          const px = point.x * width
          const py = point.y * height
          const r = 8 * unit
          context.beginPath()
          context.arc(px, py, r, 0, Math.PI * 2)
          context.moveTo(px - r * 1.5, py)
          context.lineTo(px + r * 1.5, py)
          context.moveTo(px, py - r * 1.5)
          context.lineTo(px, py + r * 1.5)
          context.stroke()
        })
      } else {
        context.beginPath()
        let previous: typeof visible[number]
        for (const point of visible) {
          if (point) {
            const connect = previous && (!route || Math.abs(previous.x - point.x) < 0.7)
            context[connect ? 'lineTo' : 'moveTo'](point.x * width, point.y * height)
          }
          previous = point
        }
        if ((mode === 'region' || mode === 'zone' || mode === 'zoneMorph') && corners.length >= 3) {
          context.closePath()
          context.fillStyle = mode === 'region' ? '#91f3cb44' : '#f2b84b38'
          context.fill()
        }
        context.stroke()
        if (mode === 'arrow' && visible.length >= 2) {
          const prev = visible.at(-2)
          const tip = visible.at(-1)
          if (prev && tip) {
            const dx = (tip.x - prev.x) * width
            const dy = (tip.y - prev.y) * height
            const angle = Math.atan2(dy, dx)
            const tipX = tip.x * width
            const tipY = tip.y * height
            const head = 12 * unit
            context.beginPath()
            context.moveTo(tipX, tipY)
            context.lineTo(tipX - Math.cos(angle - 0.5) * head, tipY - Math.sin(angle - 0.5) * head)
            context.moveTo(tipX, tipY)
            context.lineTo(tipX - Math.cos(angle + 0.5) * head, tipY - Math.sin(angle + 0.5) * head)
            context.stroke()
          }
        }
        visible.forEach((point, index) => {
          if (!point || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return
          const endpoint = route && (index === 0 || index === visible.length - 1)
          context.beginPath()
          context.arc(point.x * width, point.y * height, (endpoint || (route && index === (selected ?? -2) + 1) ? 6 : 4) * unit, 0, Math.PI * 2)
          if (endpoint) {
            context.fillStyle = '#ffc681'
            context.fill()
          } else context.stroke()
        })
      }
    }
    const x = cursor.x * width
    const y = cursor.y * height
    context.beginPath()
    context.moveTo(x - 8 * unit, y)
    context.lineTo(x + 8 * unit, y)
    context.moveTo(x, y - 8 * unit)
    context.lineTo(x, y + 8 * unit)
    context.stroke()
  }, [corners, cursor, width, height, scale, mode, route, selected, projectPoint])

  function add(x: number, y: number) {
    if (selected === undefined && settings.maximum > 1 && corners.length >= settings.maximum) {
      setError('This drawing already has ' + settings.maximum + ' points.')
      return
    }
    const coordinates = pick(x, y)
    if (!coordinates) {
      setError('Choose a point on the visible map.')
      return
    }
    setCursor({ x, y })
    savePoint({ x, y, coordinates })
  }

  function savePoint(point: Corner) {
    if (route && selected === undefined && corners.length >= maxLegWaypoints) {
      setError('This leg already has ' + maxLegWaypoints + ' waypoints.')
      return
    }
    setError('')
    setImportNotice('')
    if (route) {
      setLatitude(String(point.coordinates[1]))
      setLongitude(String(point.coordinates[0]))
    }
    setCorners(selected !== undefined ? corners.map((item, index) => index === selected ? point : item)
      : settings.maximum === 1 ? [point] : [...corners, point])
  }

  function selectWaypoint(index?: number) {
    setSelected(index)
    const point = index === undefined ? undefined : corners[index]
    setLatitude(point ? String(point.coordinates[1]) : '')
    setLongitude(point ? String(point.coordinates[0]) : '')
    setError('')
  }

  return <div className="region-sketch" data-mode={mode} onKeyDown={event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }}>
    {createPortal(<button type="button" ref={input} className="region-sketch-surface"
      aria-label={settings.surface} aria-describedby="region-sketch-help"
      onClick={event => {
        if (!event.detail) {
          add(cursor.x, cursor.y)
          return
        }
        const rect = event.currentTarget.getBoundingClientRect()
        add((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height)
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }
        const dx = event.key === 'ArrowLeft' ? -0.02 : event.key === 'ArrowRight' ? 0.02 : 0
        const dy = event.key === 'ArrowUp' ? -0.02 : event.key === 'ArrowDown' ? 0.02 : 0
        if (dx || dy) {
          event.preventDefault()
          setCursor(({ x, y }) => ({ x: Math.max(0, Math.min(1, x + dx)), y: Math.max(0, Math.min(1, y + dy)) }))
        }
      }}><canvas ref={canvas} width={width} height={height} /></button>, stage)}
    <div className="region-sketch-controls">
      {route ? <>
        <label>Waypoint
          <select aria-label="Waypoint to edit" value={selected ?? ''} onChange={event =>
            selectWaypoint(event.target.value === '' ? undefined : Number(event.target.value))}>
            <option value="">Add a waypoint</option>
            {ring.map(([lon, lat], index) => <option key={index} value={index}>
              {index + 1} · {lat.toFixed(4)}°, {lon.toFixed(4)}°
            </option>)}
          </select>
        </label>
        <button type="button" className="secondary-button" disabled={selected === undefined}
          onClick={() => {
            setCorners(corners.filter((_, index) => index !== selected))
            selectWaypoint()
            setImportNotice('')
          }}>Remove waypoint</button>
      </> : <>
        <label>{settings.nameLabel} <input value={name} maxLength={settings.nameLimit} onChange={event => setName(event.target.value)} /></label>
        <button type="button" className="secondary-button" disabled={!corners.length}
          onClick={() => { setError(''); setCorners(corners.slice(0, -1)) }}>{settings.undo}</button>
      </>}
      <button type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
      <button type="button" className="secondary-button" disabled={importing || (!clearingRoute && corners.length < settings.minimum) || Boolean(issue) || !text}
        onClick={() => onSave({ name: text, ring })}>{settings.save}</button>
    </div>
    {route && <div className="region-sketch-controls">
      <TrackImportControls onBusyChange={setImporting} start={[route.from.longitude, route.from.latitude]} end={[route.to.longitude, route.to.latitude]}
        onImport={(waypoints, message) => {
          setCorners(waypoints.map(coordinates => ({ coordinates })))
          selectWaypoint()
          setImportNotice(message)
          onFitPath(waypoints)
        }} />
      <button type="button" className="secondary-button" disabled={corners.length < 2}
        onClick={() => {
          setCorners(corners.slice().reverse())
          selectWaypoint()
          setImportNotice('')
        }}>Reverse waypoints</button>
    </div>}
    {route && <form className="region-sketch-controls route-waypoint-coordinates" onSubmit={event => {
      event.preventDefault()
      savePoint({ coordinates: [Number(longitude), Number(latitude)] })
    }}>
      <label>Waypoint latitude <input type="number" min={-90} max={90} step="any" required value={latitude}
        onChange={event => setLatitude(event.target.value)} /></label>
      <label>Waypoint longitude <input type="number" min={-180} max={180} step="any" required value={longitude}
        onChange={event => setLongitude(event.target.value)} /></label>
      <button type="submit" className="secondary-button">{selected === undefined ? 'Add coordinates' : 'Update coordinates'}</button>
    </form>}
    <p id="region-sketch-help" role="status">{error || issue || importNotice || (mode === 'stop' && corners[0]
      ? 'Latitude ' + corners[0].coordinates[1] + '°, longitude ' + corners[0].coordinates[0] + '°'
      : route ? (selected === undefined ? settings.help : 'Click the map or update coordinates to move waypoint ' + (selected + 1) + '.')
        + ' ' + corners.length + '/' + maxLegWaypoints + ' waypoints. Use arrow keys and Enter to place a point.'
      : corners.length ? corners.length + ' ' + settings.noun + (corners.length === 1 ? '' : 's') + ' placed.'
        + (corners.length < settings.minimum ? ' Use at least ' + settings.minimum + '.' : '')
      : settings.help + ' Use the arrow keys and Enter to place a point with the keyboard.')}</p>
  </div>
}
