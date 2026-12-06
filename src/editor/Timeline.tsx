import { useEffect, useId, useRef, useState } from 'react'
import { Flag, Lock, Plus, Redo2, Trash2, Undo2, Unlock } from 'lucide-react'
import { activeStops, type Project } from '../project'
import {
  createTimeline, cueNameLimit, fps, frameCount, legEasings, maxCues, maxTimelineFrames,
  parseTimecode, routeLegCount, routeTimeline, timecode, type Cue, type LegTiming, type Timeline,
} from '../timeline'

function TimeField({ label, value, min, max, disabled, onCommit }: {
  label: string, value: number, min: number, max: number,
  disabled?: boolean, onCommit: (frame: number) => void,
}) {
  const id = useId()
  const [draft, setDraft] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  function commit(text: string) {
    const next = parseTimecode(text)
    if (next === undefined || next < min || next > max) {
      setInvalid(true)
      return
    }
    setDraft(undefined)
    setInvalid(false)
    if (next !== value) onCommit(next)
  }
  return (
    <label className="time-field">
      <span id={id}>{label}</span>
      <input value={draft ?? timecode(value)} aria-labelledby={id} aria-invalid={invalid} disabled={disabled}
        aria-describedby={invalid ? id + '-error' : undefined}
        title={'MM:SS:FF · ' + timecode(min) + ' to ' + timecode(max)}
        onChange={event => { setDraft(event.target.value); setInvalid(false) }}
        onBlur={event => { if (draft !== undefined) commit(event.currentTarget.value) }}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit(event.currentTarget.value)
          }
          if (event.key === 'Escape') {
            setDraft(undefined)
            setInvalid(false)
          }
        }} />
      {invalid && <small id={id + '-error'} role="alert">{timecode(min)} to {timecode(max)} (MM:SS:FF)</small>}
    </label>
  )
}

function CueName({ cue, onCommit }: { cue: Cue, onCommit: (name: string) => void }) {
  const [draft, setDraft] = useState<string>()
  return <input aria-label={'Name for ' + cue.name} value={draft ?? cue.name} maxLength={cueNameLimit}
    onChange={event => setDraft(event.target.value)}
    onBlur={() => {
      const name = draft?.trim()
      if (name && name !== cue.name) onCommit(name)
      setDraft(undefined)
    }}
    onKeyDown={event => {
      if (event.key === 'Enter') event.currentTarget.blur()
      if (event.key === 'Escape') setDraft(undefined)
    }} />
}

function Ruler({ timeline, position, snap, onSeek, onMove }: {
  timeline: Timeline, position: number, snap: boolean,
  onSeek: (frame: number) => void, onMove: (cue: Cue, frame: number) => void,
}) {
  const track = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ x: number, moved: boolean }>(null)
  const [drag, setDrag] = useState<{ id: string, frame: number }>()
  const { end, legs, cues } = timeline
  const percent = (frame: number) => (frame / end * 100) + '%'
  function atPointer(x: number, ignore?: string) {
    const bounds = track.current!.getBoundingClientRect()
    const raw = Math.max(0, Math.min(end, Math.round((x - bounds.left) / bounds.width * end)))
    if (!snap) return raw
    const points = [0, end, ...legs.flatMap(leg => [leg.departure, leg.arrival]),
      ...cues.filter(cue => cue.id !== ignore).map(cue => cue.frame)]
    const nearest = points.reduce((closest, frame) =>
      Math.abs(frame - raw) < Math.abs(closest - raw) ? frame : closest)
    return Math.abs(nearest - raw) <= Math.round(8 / bounds.width * end) ? nearest : raw
  }
  return (
    <div className="time-ruler">
      <div className="time-ruler-track" ref={track}>
        <button type="button" className="time-ruler-seek" aria-label="Seek on timeline"
          onClick={event => { if (event.detail) onSeek(atPointer(event.clientX)); else onSeek(0) }}>
          {legs.map((leg, index) => <span key={index} style={{
            left: percent(leg.departure), width: percent(leg.arrival - leg.departure),
          }} />)}
        </button>
        <div className="time-playhead" style={{ left: percent(position) }} />
        {cues.map(cue => <button type="button" key={cue.id} className="time-marker"
          style={{ left: percent(drag?.id === cue.id ? drag.frame : cue.frame) }}
          title={cue.name + ' · ' + timecode(cue.frame)} aria-label={'Jump to ' + cue.name}
          onClick={event => { if (event.detail === 0) onSeek(cue.frame) }}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            gesture.current = { x: event.clientX, moved: false }
          }}
          onPointerMove={event => {
            const start = gesture.current
            if (!start || cue.locked || (!start.moved && Math.abs(start.x - event.clientX) < 4)) return
            start.moved = true
            const frame = Math.min(end - 1, atPointer(event.clientX, cue.id))
            setDrag({ id: cue.id, frame })
            onSeek(frame)
          }}
          onPointerUp={event => {
            if (!gesture.current) return
            const moved = gesture.current.moved
            gesture.current = null
            setDrag(undefined)
            if (moved) onMove(cue, Math.min(end - 1, atPointer(event.clientX, cue.id)))
            else onSeek(cue.frame)
          }}
          onPointerCancel={() => { gesture.current = null; setDrag(undefined) }}>
          {cue.locked ? <Lock size={14} /> : <Flag size={14} />}
        </button>)}
      </div>
      <div className="time-ruler-labels"><span>{timecode(0)}</span><span>{timecode(end)}</span></div>
    </div>
  )
}

export function TimelineEditor({ project, position, ready, busy, onSeek, onChange, onUndo, onRedo, canUndo, canRedo }: {
  project: Project, position: number, ready: boolean, busy: boolean, onSeek: (frame: number) => void,
  onChange: (timeline: Timeline | null, previewFrame?: number) => void,
  onUndo: () => void, onRedo: () => void, canUndo: boolean, canRedo: boolean,
}) {
  const timeline = routeTimeline(project)
  const stops = activeStops(project)
  const [snap, setSnap] = useState(true)
  const cueShortcut = useRef<HTMLButtonElement>(null)
  const sortedCues = timeline ? [...timeline.cues].sort((a, b) => a.frame - b.frame) : []

  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      const target = event.target
      if (event.defaultPrevented || event.repeat || event.key.toLowerCase() !== 'm'
        || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || !(target instanceof HTMLElement) || target.isContentEditable
        || target.closest('input, textarea, select, dialog')) return
      if (cueShortcut.current && !cueShortcut.current.disabled) {
        event.preventDefault()
        cueShortcut.current.click()
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [])

  if (project.preset === 'reveal') return null

  function changeLeg(index: number, changes: Partial<LegTiming>, seek?: number) {
    if (!timeline) return
    const legs = timeline.legs.map((leg, item) => item === index ? { ...leg, ...changes } : leg)
    const end = Math.max(timeline.end, legs.at(-1)!.arrival + 1)
    onChange({ ...timeline, legs, end }, seek)
  }

  function updateCue(cue: Cue, changes: Partial<Omit<Cue, 'id'>>, seek?: number) {
    if (!timeline || Object.entries(changes).every(([key, value]) => cue[key as keyof Cue] === value)) return
    onChange({ ...timeline, cues: timeline.cues.map(item => item.id === cue.id ? { ...item, ...changes } : item) }, seek)
  }

  function addCue() {
    if (!timeline || timeline.cues.length >= maxCues) return
    const frame = Math.min(position, timeline.end - 1)
    const cue = { id: crypto.randomUUID(), name: 'Cue ' + timecode(frame), frame, locked: false }
    onChange({ ...timeline, cues: [...timeline.cues, cue] }, frame)
  }

  return (
    <section className="timeline card" aria-label="Route timeline">
      <fieldset disabled={busy}>
        <div className="timeline-heading">
          <h2>Route timeline</h2>
          <div className="timeline-actions">
            <button className="icon-button" type="button" aria-label="Undo timeline edit" title="Undo timeline edit" disabled={!canUndo} onClick={onUndo}><Undo2 size={16} /></button>
            <button className="icon-button" type="button" aria-label="Redo timeline edit" title="Redo timeline edit" disabled={!canRedo} onClick={onRedo}><Redo2 size={16} /></button>
            <button className="secondary-button" type="button" title={timeline ? 'Clear precise timing. Undo restores it.' : undefined}
              onClick={() => onChange(timeline ? null : createTimeline(routeLegCount(project), frameCount(project)))}>
              {timeline ? 'Use automatic timing' : 'Set precise timing'}
            </button>
          </div>
        </div>
        {!timeline && <p className="setting-description">Set exact departure and arrival times, hold at stops, and mark narration cues.</p>}
        {timeline && <>
          <Ruler timeline={timeline} snap={snap} position={position} onSeek={onSeek}
            onMove={(cue, frame) => updateCue(cue, { frame }, frame)} />
          <div className="timeline-toolbar">
            <label className="timeline-snap"><input type="checkbox" checked={snap} onChange={event => setSnap(event.target.checked)} /> Snap to cues</label>
            <button className="secondary-button" type="button" ref={cueShortcut} aria-keyshortcuts="M"
              disabled={!ready || timeline.cues.length >= maxCues} onClick={addCue}>
              <Plus size={15} /> Add cue <kbd>M</kbd>
            </button>
          </div>
          <div className="timeline-legs">
            {timeline.legs.map((leg, index) => {
              const previousArrival = timeline.legs[index - 1]?.arrival ?? 0
              const nextDeparture = timeline.legs[index + 1]?.departure ?? maxTimelineFrames - 1
              return (
                <div className="timeline-leg" key={stops[index].id + '>' + stops[index + 1].id}>
                  <div>
                    <strong>{stops[index].name} → {stops[index + 1].name}</strong>
                    <small>{timecode(leg.arrival - leg.departure)} travel · {timecode(leg.departure - previousArrival)} hold before departure</small>
                  </div>
                  <TimeField label={'Departure · ' + stops[index].name} value={leg.departure} min={previousArrival} max={leg.arrival - 1}
                    onCommit={departure => changeLeg(index, { departure }, departure)} />
                  <TimeField label={'Arrival · ' + stops[index + 1].name} value={leg.arrival} min={leg.departure + 1} max={nextDeparture}
                    onCommit={arrival => changeLeg(index, { arrival }, arrival)} />
                  <label className="time-field"><span>Easing</span>
                    <select aria-label={'Easing · ' + stops[index].name + ' to ' + stops[index + 1].name} value={leg.easing}
                      onChange={event => changeLeg(index, { easing: event.target.value as LegTiming['easing'] })}>
                      {Object.entries(legEasings).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                </div>
              )
            })}
          </div>
          <div className="timeline-end">
            <TimeField label="Clip end" value={timeline.end} max={maxTimelineFrames}
              min={Math.max(timeline.legs.at(-1)!.arrival, ...timeline.cues.map(cue => cue.frame)) + 1}
              onCommit={end => onChange({ ...timeline, end }, end - 1)} />
            <small>{timecode(timeline.end - timeline.legs.at(-1)!.arrival)} final hold · {timeline.end} frames at {fps} fps</small>
          </div>
          {sortedCues.length > 0 && <div className="timeline-cues">
            <h3>Narration cues</h3>
            {sortedCues.map(cue => <div className="timeline-cue" key={cue.id}>
              <button type="button" className="icon-button" aria-label={'Seek to ' + cue.name} title="Jump to cue" onClick={() => onSeek(cue.frame)}><Flag size={15} /></button>
              <CueName cue={cue} onCommit={name => updateCue(cue, { name })} />
              <TimeField label="Cue time" value={cue.frame} min={0} max={timeline.end - 1} disabled={cue.locked}
                onCommit={frame => updateCue(cue, { frame }, frame)} />
              <button type="button" className="icon-button" aria-label={(cue.locked ? 'Unlock ' : 'Lock ') + cue.name}
                onClick={() => updateCue(cue, { locked: !cue.locked })}>{cue.locked ? <Lock size={15} /> : <Unlock size={15} />}</button>
              <button type="button" className="icon-button" aria-label={'Remove ' + cue.name} disabled={cue.locked}
                onClick={() => onChange({ ...timeline, cues: timeline.cues.filter(item => item.id !== cue.id) })}><Trash2 size={15} /></button>
            </div>)}
          </div>}
        </>}
      </fieldset>
    </section>
  )
}
