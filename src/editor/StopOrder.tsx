import { useLayoutEffect, useRef, useState, type DragEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Redo2, Undo2 } from 'lucide-react'
import type { City } from '../project'
import { CityFlag } from './CityPicker'

export type StopOrderControls = {
  onMove: (from: number, to: number) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}

type DropTarget = { index: number, after: boolean }

function dropTarget(event: DragEvent<HTMLLIElement>, index: number): DropTarget {
  const box = event.currentTarget.getBoundingClientRect()
  return { index, after: event.clientY >= box.top + box.height / 2 }
}

export function StopOrder({ stops, controls }: { stops: City[], controls: StopOrderControls }) {
  const dragging = useRef<number | undefined>(undefined)
  const list = useRef<HTMLOListElement>(null)
  const focusAfterMove = useRef<{ index: number, action: 'up' | 'down' } | undefined>(undefined)
  const [target, setTarget] = useState<DropTarget>()
  const [announcement, setAnnouncement] = useState('')

  useLayoutEffect(() => {
    const focus = focusAfterMove.current
    if (!focus) return
    focusAfterMove.current = undefined
    const row = list.current?.children[focus.index]
    const control = row?.querySelector<HTMLButtonElement>('button[data-move="' + focus.action + '"]:enabled')
      ?? row?.querySelector<HTMLButtonElement>('button:enabled')
    control?.focus()
  }, [stops])

  function move(from: number, to: number, action?: 'up' | 'down') {
    if (from === to || !stops[from] || !stops[to]) return
    if (action) focusAfterMove.current = { index: to, action }
    controls.onMove(from, to)
    setAnnouncement(stops[from].name + ' moved to stop ' + (to + 1) + ' of ' + stops.length + '.')
  }

  function clearDrag() {
    dragging.current = undefined
    setTarget(undefined)
  }

  return <div className="stop-order">
    <p className="setting-description">Leg times and narration cues stay in place. Arrival-linked effects follow their stops. Camera shots use the revised route.</p>
    <ol ref={list} aria-label="Stop order">
      {stops.map((city, index) => <li key={city.id}
        data-drop={target?.index === index ? target.after ? 'after' : 'before' : undefined}
        onDragOver={event => {
          if (dragging.current === undefined) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          const position = dropTarget(event, index)
          setTarget(previous => previous?.index === index && previous.after === position.after ? previous : position)
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setTarget(previous => previous?.index === index ? undefined : previous)
          }
        }}
        onDrop={event => {
          const from = dragging.current
          if (from === undefined) return
          event.preventDefault()
          const { after } = dropTarget(event, index)
          const boundary = index + Number(after)
          move(from, boundary - Number(from < boundary))
          clearDrag()
        }}>
        <span className="reorder-grip" draggable aria-hidden="true" title="Drag to reorder"
          onDragStart={event => {
            dragging.current = index
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', city.name)
          }} onDragEnd={clearDrag}><GripVertical size={17} /></span>
        <span className="stop-flag"><CityFlag city={city} /></span>
        <span className="reorder-stop-name" title={city.name}>{city.name}</span>
        <button type="button" className="icon-button" data-move="up" disabled={index === 0}
          aria-label={'Move ' + city.name + ' up'} onClick={() => move(index, index - 1, 'up')}><ArrowUp size={15} /></button>
        <button type="button" className="icon-button" data-move="down" disabled={index === stops.length - 1}
          aria-label={'Move ' + city.name + ' down'} onClick={() => move(index, index + 1, 'down')}><ArrowDown size={15} /></button>
      </li>)}
    </ol>
    <div className="stop-order-history">
      <button type="button" className="secondary-button" disabled={!controls.canUndo} onClick={() => { controls.onUndo(); setAnnouncement('Stop order restored.') }}>
        <Undo2 size={14} /> Undo
      </button>
      <button type="button" className="secondary-button" disabled={!controls.canRedo} onClick={() => { controls.onRedo(); setAnnouncement('Stop order reapplied.') }}>
        <Redo2 size={14} /> Redo
      </button>
    </div>
    <span className="stop-order-announcement" role="status">{announcement}</span>
  </div>
}
