import { useRef, useState } from 'react'
import { Diamond, Video } from 'lucide-react'
import {
  cameraDistance, cameraPresets, createCameraShot, keyFrame, maxCameraShots, shotRange, validCameraTrack,
  type CameraKey, type CameraPose, type CameraPreset, type CameraShot,
} from '../cameraTrack'
import { activeStops, type Project } from '../project'
import { createTimeline, frameCount, legEasings, routeLegCount, routeTimeline, timecode } from '../timeline'
import { TimeField } from './Timeline'

export type CameraPreview = { shots: CameraShot[], start: number, end: number }

export function CameraPresetEditor({ project, ready, busy, position, previewing, getPose, onPreview, onCancel, onChange, onSeek }: {
  project: Project, ready: boolean, busy: boolean, position: number, previewing: boolean,
  getPose: (frame: number) => CameraPose | undefined, onPreview: (preview: CameraPreview) => void,
  onCancel: () => void, onChange: (shots: CameraShot[], frame: number) => void, onSeek: (frame: number) => void,
}) {
  const stops = activeStops(project)
  const [preset, setPreset] = useState<CameraPreset>('follow')
  const [legIndex, setLegIndex] = useState(0)
  const [targetIndex, setTargetIndex] = useState<number>()
  const [startFrame, setStartFrame] = useState<number>()
  const [endFrame, setEndFrame] = useState<number>()
  const [endCue, setEndCue] = useState('')
  const [selection, setSelection] = useState<{ id: string, index: number }>()
  const [error, setError] = useState('')
  const ruler = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ x: number, moved: boolean }>(null)
  const [drag, setDrag] = useState<{ id: string, index: number, frame: number }>()

  if (project.preset === 'reveal') return null
  const timeline = routeTimeline(project) ?? createTimeline(routeLegCount(project), frameCount(project))

  const { cues, shots } = timeline
  const last = timeline.end - 1
  const leg = timeline.legs[legIndex] ?? timeline.legs[0]
  const next = timeline.legs[legIndex + 1]
  const targetStop = Math.min(targetIndex ?? legIndex + 1, stops.length - 1)
  const holds = preset === 'hold' || preset === 'orbit'
  const defaultStart = preset === 'earth' ? 0 : holds && leg.arrival < last ? leg.arrival : leg.departure
  const defaultEnd = holds && leg.arrival < last ? Math.max(leg.arrival + 1, next?.departure ?? last) : leg.arrival
  const start = Math.min(startFrame ?? defaultStart, last - 1)
  const linkedEnd = cues.find(cue => cue.id === endCue)
  const end = linkedEnd?.frame ?? Math.min(endFrame ?? defaultEnd, last)
  function pointerFrame(x: number) {
    const bounds = ruler.current!.getBoundingClientRect()
    return Math.max(0, Math.min(last, Math.round((x - bounds.left) / bounds.width * last)))
  }
  const overlaps = shots.filter(shot => {
    const range = shotRange(shot, cues)
    return range.start < end && range.end > start
  })
  const partialOverlap = overlaps.some(shot => {
    const range = shotRange(shot, cues)
    return range.start < start || range.end > end
  })
  const selectedShot = shots.find(shot => shot.id === selection?.id)
  const activeKey = selectedShot?.keys[selection?.index ?? 0]

  function editForm(change: () => void) {
    if (previewing) onCancel()
    setError('')
    change()
  }

  function resetRange() {
    setStartFrame(undefined)
    setEndFrame(undefined)
    setEndCue('')
    setTargetIndex(undefined)
  }

  function makeShot(preview: boolean) {
    const opening = getPose(start)
    const closing = getPose(end)
    const overview = getPose(Math.round((leg.departure + leg.arrival) / 2))
    if (!opening || !closing || !overview || start >= end || partialOverlap) return
    const routeTarget = targetStop / (stops.length - 1)
    const destination = preset === 'hold'
      ? { ...opening, target: routeTarget }
      : { ...closing, target: routeTarget, distance: project.camera.closing }
    const wide = Math.min(16_000, Math.max(opening.distance, overview.distance, destination.distance * 2))
    const middle = {
      ...overview,
      target: preset === 'follow' ? (legIndex + .5) / (stops.length - 1) : opening.target,
      distance: wide,
    }
    const id = preview ? 'preview-shot' : crypto.randomUUID()
    const shot = createCameraShot(id, preset, start, end, opening, destination, middle, linkedEnd?.id)
    const revised = [...shots.filter(existing => !overlaps.includes(existing)), shot]
    if (!validCameraTrack(revised, cues, timeline.end)) return
    if (preview) onPreview({ shots: revised, start, end })
    else {
      setSelection({ id, index: 0 })
      onChange(revised, start)
    }
  }

  function selectKey(shot: CameraShot, index: number) {
    if (previewing) onCancel()
    setError('')
    setSelection({ id: shot.id, index })
    onSeek(keyFrame(shot.keys[index], cues))
  }

  function editKey(shot: CameraShot, index: number, patch: Partial<CameraKey>) {
    const keys = shot.keys.map((key, item) => item === index ? { ...key, ...patch } : key)
    const revised = shots.map(item => item === shot ? { ...shot, keys } : item)
    if (!validCameraTrack(revised, cues, timeline.end)) {
      setError('That time would cross another camera keyframe or overlap a camera shot.')
      return
    }
    setError('')
    onChange(revised, keyFrame(keys[index], cues))
  }

  const cannotApply = !ready || end <= start || partialOverlap || shots.length - overlaps.length >= maxCameraShots
  const orderedShots = [...shots].sort((a, b) => shotRange(a, cues).start - shotRange(b, cues).start)

  return <section className="timeline camera-presets" aria-label="Camera moves">
    <fieldset disabled={busy}>
      <div className="timeline-heading"><h2><Video size={16} /> Camera move</h2>
        {previewing && <button className="secondary-button" type="button" onClick={onCancel}>Exit preview</button>}
      </div>
      <div className="camera-preset-actions" role="group" aria-label="Camera move preset">
        {Object.entries(cameraPresets).map(([id, name]) => <button type="button" className="secondary-button" key={id}
          aria-pressed={preset === id} onClick={() => editForm(() => {
            setPreset(id as CameraPreset)
            resetRange()
          })}>{name}</button>)}
      </div>
      {preset === 'earth' && <p className="setting-description">
        Opens on the whole globe centered on the target stop and zooms in to land on your chosen cue.
      </p>}
      <div className="camera-preset-fields">
        <label className="time-field"><span>Along leg</span>
          <select aria-label="Along leg" value={legIndex} onChange={event => editForm(() => {
            setLegIndex(Number(event.target.value))
            resetRange()
          })}>
            {timeline.legs.map((_, index) => <option value={index} key={index}>{stops[index].name} → {stops[index + 1].name}</option>)}
          </select>
        </label>
        {preset !== 'follow' && <label className="time-field"><span>Target stop</span>
          <select aria-label="Target stop" value={targetStop} onChange={event => editForm(() => setTargetIndex(Number(event.target.value)))}>
            {stops.map((stop, index) => <option key={stop.id} value={index}>{stop.name}</option>)}
          </select>
        </label>}
        <TimeField label="Start" value={start} min={0} max={last - 1}
          onCommit={frame => editForm(() => setStartFrame(frame))} />
        <TimeField label="End" value={end} min={1} max={last} disabled={Boolean(linkedEnd)}
          onCommit={frame => editForm(() => setEndFrame(frame))} />
        {cues.length > 0 && <label className="time-field"><span>Land at cue</span>
          <select aria-label="Land at cue" value={linkedEnd?.id ?? ''} onChange={event => editForm(() => {
            setEndFrame(end)
            setEndCue(event.target.value)
          })}>
            <option value="">Fixed time</option>
            {cues.map(cue => <option key={cue.id} value={cue.id}>{cue.name} · {timecode(cue.frame)}</option>)}
          </select>
        </label>}
      </div>
      {(partialOverlap || overlaps.length > 0 || end <= start) && <p className="setting-description" role="status">
        {end <= start ? 'Choose an end after the start.'
          : partialOverlap ? 'This range overlaps part of another shot. Cover the whole shot to replace it.'
            : 'Apply will replace ' + overlaps.map(shot => cameraPresets[shot.preset] + ' (' + timecode(shotRange(shot, cues).start) + ' to ' + timecode(shotRange(shot, cues).end) + ')').join(', ') + '.'}
      </p>}
      <div className="camera-preset-actions">
        <button className="secondary-button" type="button" disabled={cannotApply} onClick={() => makeShot(true)}>Preview preset</button>
        <button className="secondary-button apply-camera-preset" type="button" disabled={cannotApply} onClick={() => makeShot(false)}>Apply preset</button>
      </div>

      {orderedShots.length > 0 && <>
        <div className="camera-key-track" aria-label="Camera keyframe track" ref={ruler}>
          <div className="time-playhead" style={{ left: (position / last * 100) + '%' }} />
          {orderedShots.map(shot => {
            const range = shotRange(shot, cues)
            return <div key={shot.id}>
              <span className="camera-key-span" style={{
                left: (range.start / last * 100) + '%', width: ((range.end - range.start) / last * 100) + '%',
              }} />
              {shot.keys.map((key, index) => {
                const frame = drag?.id === shot.id && drag.index === index ? drag.frame : keyFrame(key, cues)
                const selected = selection?.id === shot.id && selection.index === index
                return <button type="button" key={index} className="camera-key-marker"
                  style={{ left: (frame / last * 100) + '%', top: index === 0 ? 2 : 18 }}
                  aria-label={'Select ' + cameraPresets[shot.preset] + ' key at ' + timecode(frame)}
                  aria-pressed={selected} title={key.cue ? 'Linked to cue' : 'Drag to move this keyframe'}
                  onClick={event => { if (event.detail === 0) selectKey(shot, index) }}
                  onPointerDown={event => {
                    if (event.button !== 0) return
                    event.currentTarget.setPointerCapture(event.pointerId)
                    gesture.current = { x: event.clientX, moved: false }
                  }}
                  onPointerMove={event => {
                    const initial = gesture.current
                    if (!initial || key.cue || (!initial.moved && Math.abs(event.clientX - initial.x) < 4)) return
                    initial.moved = true
                    setDrag({ id: shot.id, index, frame: pointerFrame(event.clientX) })
                  }}
                  onPointerUp={event => {
                    const moved = gesture.current?.moved
                    gesture.current = null
                    setDrag(undefined)
                    if (moved) {
                      setSelection({ id: shot.id, index })
                      editKey(shot, index, { frame: pointerFrame(event.clientX) })
                    } else selectKey(shot, index)
                  }}
                  onPointerCancel={() => { gesture.current = null; setDrag(undefined) }}><Diamond size={13} /></button>
              })}
            </div>
          })}
        </div>
        <div className="camera-shot-list">
          {orderedShots.map(shot => <div key={shot.id}>
            <strong>{cameraPresets[shot.preset]}</strong>
            <div className="camera-preset-actions">
              {shot.keys.map((key, index) => <button className="secondary-button" type="button" key={index}
                aria-label={cameraPresets[shot.preset] + ' keyframe ' + (index + 1) + ' at ' + timecode(keyFrame(key, cues))}
                aria-pressed={selectedShot === shot && selection?.index === index}
                onClick={() => selectKey(shot, index)}><Diamond size={13} /> {timecode(keyFrame(key, cues))}</button>)}
            </div>
          </div>)}
        </div>
      </>}

      {selectedShot && activeKey && selection && <div className="camera-key-editor">
        <h3>{cameraPresets[selectedShot.preset]} · Keyframe {selection.index + 1}</h3>
        <div className="camera-preset-fields" key={selection.id + ':' + selection.index + ':' + keyFrame(activeKey, cues)}>
          <TimeField label="Keyframe time" value={keyFrame(activeKey, cues)} min={0} max={last} disabled={Boolean(activeKey.cue)}
            onCommit={frame => editKey(selectedShot, selection.index, { frame })} />
          <label className="time-field"><span>Keyframe cue</span>
            <select aria-label="Keyframe cue" value={activeKey.cue ?? ''} onChange={event => editKey(selectedShot, selection.index, {
              frame: keyFrame(activeKey, cues), cue: event.target.value || undefined,
            })}>
              <option value="">Fixed time</option>
              {cues.map(cue => <option key={cue.id} value={cue.id}>{cue.name} · {timecode(cue.frame)}</option>)}
            </select>
          </label>
          <label className="time-field"><span>Camera target</span>
            <select aria-label="Camera target" value={activeKey.target} onChange={event => editKey(selectedShot, selection.index, { target: Number(event.target.value) })}>
              {stops.every((_, index) => activeKey.target !== index / (stops.length - 1)) &&
                <option value={activeKey.target}>Along route ({Math.round(activeKey.target * 100)}%)</option>}
              {stops.map((stop, index) => <option key={stop.id} value={index / (stops.length - 1)}>{stop.name}</option>)}
              {stops.length % 2 === 0 && activeKey.target !== .5 && <option value={.5}>Route midpoint</option>}
            </select>
          </label>
          <label className="time-field"><span>Camera distance (km)</span>
            <input type="number" min={cameraDistance.min} max={cameraDistance.max} step="any"
              key={activeKey.distance} defaultValue={Math.round(activeKey.distance)} onBlur={event => {
                const distance = event.currentTarget.valueAsNumber
                if (Number.isFinite(distance) && distance >= cameraDistance.min && distance <= cameraDistance.max) {
                  if (distance !== Math.round(activeKey.distance)) editKey(selectedShot, selection.index, { distance })
                } else {
                  event.currentTarget.value = String(Math.round(activeKey.distance))
                  setError(`Enter a camera distance from ${cameraDistance.min.toLocaleString()} to ${cameraDistance.max.toLocaleString()} km.`)
                }
              }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
          </label>
          {(['pitch', 'heading'] as const).map(axis => {
            const degrees = Math.round(activeKey[axis] * 180 / Math.PI)
            const label = axis === 'pitch' ? 'Camera tilt (°)' : 'Camera bearing (°)'
            const min = axis === 'pitch' ? -90 : -180
            const max = axis === 'pitch' ? -5 : 180
            return <label className="time-field" key={axis}><span>{label}</span>
              <input type="number" min={min} max={max} step={1} key={degrees} defaultValue={degrees}
                onBlur={event => {
                  const value = event.currentTarget.valueAsNumber
                  if (Number.isInteger(value) && value >= min && value <= max && value !== degrees) {
                    editKey(selectedShot, selection.index, { [axis]: value * Math.PI / 180 })
                  } else event.currentTarget.value = String(degrees)
                }}
                onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
            </label>
          })}
          <label className="time-field"><span>Keyframe easing</span>
            <select aria-label="Keyframe easing" value={activeKey.easing} disabled={selection.index === 0} onChange={event => editKey(selectedShot, selection.index, { easing: event.target.value as CameraKey['easing'] })}>
              {Object.entries(legEasings).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
        </div>
        <button type="button" className="secondary-button" onClick={() => {
          setSelection(undefined)
          setError('')
          onChange(shots.filter(shot => shot !== selectedShot), position)
        }}>Remove camera shot</button>
      </div>}
      {error && <p className="setting-description" role="alert">{error}</p>}
    </fieldset>
  </section>
}
