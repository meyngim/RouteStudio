import { useState } from 'react'
import { activeStops, routeColors, type Project } from '../project'
import { defaultLine, lineEffects, linePatterns, setLegStyle, type LineStyle } from '../layers'
import { fps, frameCount, routeTimeline } from '../timeline'
import { resolveTrigger } from '../effects'
import { TimeField } from './Timeline'

export function RouteStyleEditor({ project, onChange, defaultOpen = false, initialIndex = -1 }: {
  project: Project, onChange: (next: Partial<Project>, previewTime?: number) => void,
  defaultOpen?: boolean, initialIndex?: number,
}) {
  const stops = activeStops(project)
  const [selected, setSelected] = useState(initialIndex)
  const index = selected >= stops.length - 1 ? -1 : selected
  const from = stops[index]?.id
  const to = stops[index + 1]?.id
  const routes = project.routeStyles
  const inherited = routes.global ?? { ...defaultLine, color: routeColors[project.routeColor].value }
  const override = routes.legs.find(leg => leg.from === from && leg.to === to)
  const style = override?.style ?? inherited
  const timeline = routeTimeline(project)
  const end = frameCount(project)
  const arrival = index >= 0 && to ? resolveTrigger(project, { kind: 'arrival', id: to }) ?? end - 1 : end - 1
  const departure = index >= 0 ? timeline?.legs[index]?.departure
    ?? resolveTrigger(project, { kind: 'arrival', id: from }) ?? 0 : 0

  function update(next: LineStyle) {
    const preview = next.window ? Math.min(end - 1, Math.floor((next.window.start + next.window.end) / 2))
      : index >= 0 ? Math.floor((departure + arrival) / 2) : Math.floor(end * 0.5)
    onChange({ routeStyles: index < 0 ? { ...routes, global: next }
      : setLegStyle(routes, from, to, next) }, preview / fps)
  }

  return <details className="graphics-details" open={defaultOpen || undefined}>
    <summary>Route line styles</summary>
    <div className="effect-fields">
      <label className="effect-field">Style target
        <select aria-label="Style target" value={index} onChange={event => setSelected(Number(event.target.value))}>
          <option value={-1}>Entire route</option>
          {stops.slice(1).map((city, i) => <option value={i} key={city.id}>{stops[i].name} → {city.name}</option>)}
        </select>
      </label>
      <div className="effect-pair">
        <label className="effect-field">Line color <input type="color" value={style.color}
          onChange={event => update({ ...style, color: event.target.value })} /></label>
        <label className="effect-field">Line pattern
          <select aria-label="Line pattern" value={style.pattern}
            onChange={event => update({ ...style, pattern: event.target.value as LineStyle['pattern'] })}>
            {Object.entries(linePatterns).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      <label className="effect-field">Line width · {style.width} px
        <input aria-label="Line width" type="range" min={1} max={24} step={0.1} value={style.width}
          onChange={event => update({ ...style, width: Number(event.target.value) })} />
      </label>
      <label className="effect-field">Line opacity · {Math.round(style.opacity * 100)}%
        <input aria-label="Line opacity" type="range" min={0} max={100} value={Math.round(style.opacity * 100)}
          onChange={event => update({ ...style, opacity: Number(event.target.value) / 100 })} />
      </label>
      <label className="effect-checkbox"><input type="checkbox" checked={style.arrow}
        onChange={event => update({ ...style, arrow: event.target.checked })} />Arrowhead</label>
      <label className="effect-field">Line animation
        <select aria-label="Line animation" value={style.effect}
          onChange={event => update({ ...style, effect: event.target.value as LineStyle['effect'] })}>
          {Object.entries(lineEffects).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="effect-checkbox"><input type="checkbox" checked={Boolean(style.window)}
        onChange={event => update({ ...style, window: event.target.checked ? { start: departure, end: Math.max(departure + 1, arrival) } : undefined })} />
        Set effect time range</label>
      {style.window && <div className="effect-pair">
        <TimeField label="Effect starts" value={style.window.start} min={0} max={Math.min(end - 1, style.window.end - 1)}
          onCommit={start => update({ ...style, window: { start, end: style.window!.end } })} />
        <TimeField label="Effect ends" value={style.window.end} min={Math.min(end, style.window.start + 1)} max={end}
          onCommit={finish => update({ ...style, window: { start: Math.min(style.window!.start, finish - 1), end: finish } })} />
      </div>}
      {(index < 0 ? routes.global : override) && <button type="button" className="secondary-button" onClick={() =>
        onChange({ routeStyles: index < 0 ? { ...routes, global: undefined }
          : setLegStyle(routes, from, to) })}>
        {index < 0 ? 'Reset route style' : 'Use entire route style'}
      </button>}
    </div>
  </details>
}
