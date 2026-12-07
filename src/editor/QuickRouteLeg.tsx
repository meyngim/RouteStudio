import { ChevronDown, Route } from 'lucide-react'
import { resolveTrigger } from '../effects'
import { defaultLine, linePatterns, setLegStyle, type LineStyle } from '../layers'
import { legWaypoints } from '../routePaths'
import { routeColors, type City, type Project } from '../project'
import { automaticTravelLeadIn, createTimeline, fps, frameCount, routeLegCount, routeTimeline, timecode, type Timeline } from '../timeline'
import { TimeField } from './Timeline'

export function QuickRouteLeg({ project, from, to, index, onTiming, onStyle, ready, onPath, onResetPath }: {
  project: Project, from: City, to: City, index: number, ready: boolean,
  onPath: (index: number) => void, onResetPath: (from: string, to: string) => void,
  onTiming: (timeline: Timeline) => void, onStyle: (styles: Project['routeStyles'], previewTime?: number) => void,
}) {
  const timeline = routeTimeline(project)
  const current = timeline?.legs[index]
  const arrival = current?.arrival ?? resolveTrigger(project, { kind: 'arrival', id: to.id }) ?? 0
  const departure = current?.departure ?? (index ? resolveTrigger(project, { kind: 'arrival', id: from.id }) ?? 0
    : Math.floor(frameCount(project) * automaticTravelLeadIn) + 1)
  const inherited = project.routeStyles.global ?? { ...defaultLine, color: routeColors[project.routeColor].value }
  const override = project.routeStyles.legs.find(leg => leg.from === from.id && leg.to === to.id)
  const style = override?.style ?? inherited
  const title = from.name + ' to ' + to.name
  const waypoints = legWaypoints(project.routePaths, from.id, to.id)

  function update(patch: Partial<LineStyle>) {
    onStyle(setLegStyle(project.routeStyles, from.id, to.id, { ...style, ...patch }), (departure + arrival) / 2 / fps)
  }

  return <details className="quick-route-leg">
    <summary aria-label={'Edit leg ' + title}>
      <span className="leg-style-swatch" style={{ color: style.color }} data-pattern={style.pattern} />
      <span>{timecode(arrival - departure)} · {linePatterns[style.pattern]}</span>
      {waypoints && <Route size={12} className="leg-path-icon" aria-label="Custom path" />}
      <ChevronDown size={13} />
    </summary>
    <div className="quick-leg-fields">
      {timeline && current ? <>
        <TimeField label={title + ' travel time'} value={arrival - departure} min={1}
          max={arrival - (timeline.legs[index - 1]?.arrival ?? 0)}
          onCommit={duration => onTiming({ ...timeline, legs: timeline.legs.map((leg, at) =>
            at === index ? { ...leg, departure: arrival - duration } : leg) })} />
        <small>Arrival stays at {timecode(arrival)}.</small>
      </> : <button type="button" className="secondary-button" onClick={() =>
        onTiming(createTimeline(routeLegCount(project), frameCount(project)))}>Set precise timing</button>}
      <div className="quick-line-style">
        <label className="effect-field">Line pattern
          <select aria-label={title + ' line pattern'} value={style.pattern}
            onChange={event => update({ pattern: event.target.value as LineStyle['pattern'] })}>
            {Object.entries(linePatterns).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="effect-field">Color
          <input aria-label={title + ' line color'} type="color" value={style.color}
            onChange={event => update({ color: event.target.value })} />
        </label>
      </div>
      <button type="button" className="secondary-button" disabled={!ready} onClick={() => onPath(index)}>
        {waypoints ? 'Edit path · ' + waypoints.length + (waypoints.length === 1 ? ' waypoint' : ' waypoints') : 'Edit path'}
      </button>
      {waypoints && <button type="button" className="secondary-button" onClick={() => onResetPath(from.id, to.id)}>Reset leg path</button>}
      {override && <button type="button" className="secondary-button" onClick={() =>
        onStyle(setLegStyle(project.routeStyles, from.id, to.id))}>Reset leg style</button>}
    </div>
  </details>
}
