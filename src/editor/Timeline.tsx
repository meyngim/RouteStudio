import { useId, useState } from 'react'
import { Flag, Lock, Redo2, Trash2, Undo2, Unlock } from 'lucide-react'
import { shotRange } from '../cameraTrack'
import { activeStops, type Project } from '../project'
import {
  createTimeline, cueNameLimit, fps, frameCount, legEasings, maxTimelineFrames,
  parseTimecode, routeLegCount, routeTimeline, timecode, type Cue, type LegTiming, type Timeline,
} from '../timeline'

export function TimeField({ label, value, min, max, disabled, onCommit }: {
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

export function TimelineEditor({ project, busy, onSeek, onChange, onUndo, onRedo, canUndo, canRedo, timingError }: {
  project: Project, busy: boolean, onSeek: (frame: number) => void,
  onChange: (timeline: Timeline | null, previewFrame?: number) => void,
  onUndo: () => void, onRedo: () => void, canUndo: boolean, canRedo: boolean, timingError: string,
}) {
  const timeline = routeTimeline(project)
  const stops = activeStops(project)
  const sortedCues = timeline ? [...timeline.cues].sort((a, b) => a.frame - b.frame) : []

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
        {timingError && <p className="setting-description" role="alert">{timingError}</p>}
        {!timeline && <p className="setting-description">Set exact departure and arrival times, hold at stops, and mark narration cues.</p>}
        {timeline && <>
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
              min={Math.max(timeline.legs.at(-1)!.arrival, ...timeline.cues.map(cue => cue.frame),
                ...timeline.shots.map(shot => shotRange(shot, timeline.cues).end)) + 1}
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
