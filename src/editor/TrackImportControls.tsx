import { useEffect, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import type { Coordinate } from '../map/geography'
import { importTrack } from '../trackImport'

function distance([firstLon, firstLat]: Coordinate, [secondLon, secondLat]: Coordinate) {
  const radians = Math.PI / 180
  const latitude = Math.sin((secondLat - firstLat) * radians / 2)
  const longitude = Math.sin((secondLon - firstLon) * radians / 2)
  const h = latitude ** 2 + Math.cos(firstLat * radians) * Math.cos(secondLat * radians) * longitude ** 2
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
}

export function TrackImportControls({ start, end, onImport, onBusyChange }: {
  start: Coordinate, end: Coordinate, onBusyChange: (busy: boolean) => void,
  onImport: (waypoints: Coordinate[], message: string) => void,
}) {
  const input = useRef<HTMLInputElement>(null)
  const request = useRef(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => { request.current += 1 }, [])

  async function load(file: File) {
    const operation = ++request.current
    setBusy(true)
    onBusyChange(true)
    setError('')
    try {
      const { waypoints, pointCount } = await importTrack(file)
      if (request.current !== operation) return
      const first = waypoints[0]
      const last = waypoints.at(-1)!
      const reversed = distance(start, last) + distance(first, end) + 1 < distance(start, first) + distance(last, end)
      const draft = reversed ? waypoints.slice().reverse() : waypoints.slice()
      // Stops remain authoritative. Avoid a nearly identical waypoint at either end.
      const endpointTolerance = 15
      if (distance(start, draft[0]) <= endpointTolerance) draft.shift()
      if (draft.length && distance(end, draft.at(-1)!) <= endpointTolerance) draft.pop()
      const count = draft.length + (draft.length === 1 ? ' waypoint' : ' waypoints')
      const action = draft.length ? count + ' ready to review.' : 'This track matches the direct leg.'
      const simplified = pointCount > waypoints.length ? ' Reduced from ' + pointCount.toLocaleString() + ' track points.' : ''
      const direction = reversed ? ' Reversed to match the leg.' : ''
      onImport(draft, action + simplified + direction)
    } catch (issue) {
      if (request.current === operation) setError(issue instanceof Error ? issue.message : 'The track could not be imported.')
    } finally {
      if (request.current === operation) {
        setBusy(false)
        onBusyChange(false)
      }
    }
  }

  return <div className="track-import">
    <button type="button" className="secondary-button" disabled={busy} onClick={() => input.current?.click()}>
      <Upload size={14} aria-hidden="true" /> {busy ? 'Reading track…' : 'Import GPX or GeoJSON'}
    </button>
    <input type="file" ref={input} hidden aria-label="Track file" accept=".gpx,.geojson,.json"
      onChange={event => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (file) void load(file)
      }} />
    {error && <p role="alert">{error}</p>}
  </div>
}
