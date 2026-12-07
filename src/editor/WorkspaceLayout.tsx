import { useEffect, useRef, useState, type KeyboardEvent } from 'react'

type Layout = { left: number, right: number, height?: number }
const storageKey = 'route-studio.workspace.v2'
const defaults: Layout = { left: 224, right: 284 }
const leftMin = 180
const rightMin = 240
const previewMin = 330
const editorMinHeight = 300
const separatorSpace = 16

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

function loadLayout(): Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    if (saved && typeof saved === 'object') {
      return {
        left: Number.isFinite(saved.left) ? clamp(saved.left, leftMin, 360) : defaults.left,
        right: Number.isFinite(saved.right) ? clamp(saved.right, rightMin, 420) : defaults.right,
        height: Number.isFinite(saved.height) ? clamp(saved.height, editorMinHeight, 820) : undefined,
      }
    }
  } catch {
    // The workspace also works with browser storage disabled.
  }
  return defaults
}

export function useWorkspaceLayout(hasStatus: boolean) {
  const workspace = useRef<HTMLElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState(loadLayout)
  const [size, setSize] = useState({ width: 1280, height: 720 })
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)

  useEffect(() => {
    const area = workspace.current!
    const row = editor.current!
    const observer = new ResizeObserver(() => {
      const width = row.clientWidth
      const height = area.clientHeight
      setSize(last => last.width === width && last.height === height ? last : { width, height })
    })
    observer.observe(area)
    observer.observe(row)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(layout)) } catch { /* This layout still works for the open session. */ }
  }, [layout])

  const sideSpace = Math.max(leftMin + rightMin, size.width - separatorSpace - previewMin)
  const right = clamp(layout.right, rightMin, Math.min(420, sideSpace - leftMin))
  const left = clamp(layout.left, leftMin, Math.min(360, sideSpace - right))
  const maxHeight = Math.max(editorMinHeight, size.height - (hasStatus ? 210 : 176))
  const defaultHeight = clamp(Math.round(size.height * 0.64), editorMinHeight, maxHeight)
  const height = clamp(layout.height ?? defaultHeight, editorMinHeight, maxHeight)
  const style = {
    '--left-panel-width': left + 'px',
    '--right-panel-width': right + 'px',
    '--upper-panel-height': height + 'px',
  } as React.CSSProperties

  const focused = leftCollapsed && rightCollapsed
  const setFocused = (next: boolean) => {
    setLeftCollapsed(next)
    setRightCollapsed(next)
  }

  function controls(side: keyof Layout) {
    const min = side === 'left' ? leftMin : side === 'right' ? rightMin : editorMinHeight
    const max = side === 'left' ? Math.min(360, sideSpace - right)
      : side === 'right' ? Math.min(420, sideSpace - left) : maxHeight
    const value = side === 'left' ? left : side === 'right' ? right : height
    const reset = () => setLayout(previous => ({ ...previous, [side]: defaults[side] }))
    return {
      value, min, max, reset,
      onResize: (next: number) => setLayout(previous => ({
        ...previous,
        left: side === 'right' ? left : previous.left,
        right: side === 'left' ? right : previous.right,
        [side]: clamp(Math.round(next), min, max),
      })),
    }
  }

  return {
    workspace, editor, style,
    focused, setFocused,
    leftCollapsed, rightCollapsed,
    setLeftCollapsed, setRightCollapsed,
    toggleLeft: () => setLeftCollapsed(value => !value),
    toggleRight: () => setRightCollapsed(value => !value),
    controls,
    reset: () => {
      setLayout(defaults)
      setLeftCollapsed(false)
      setRightCollapsed(false)
    },
  }
}

export function WorkspaceDivider({ side, controls, value, min, max, onResize, reset }: {
  side: 'left' | 'right' | 'height', controls: string, value: number, min: number, max: number,
  onResize: (value: number) => void, reset: () => void,
}) {
  const drag = useRef<{ origin: number, value: number }>(null)
  const vertical = side !== 'height'
  const direction = side === 'right' ? -1 : 1
  const label = side === 'left' ? 'Resize layers panel' : side === 'right' ? 'Resize inspector panel' : 'Resize preview and timeline'

  function keydown(event: KeyboardEvent<HTMLDivElement>) {
    const [back, forward] = vertical ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    if (![back, forward, 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const step = event.shiftKey ? 48 : 12
    onResize(event.key === 'Home' ? min : event.key === 'End' ? max : value + (event.key === forward ? step : -step) * direction)
  }

  return <div className={'workspace-divider divider-' + side} role="separator" tabIndex={0} aria-label={label}
    aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-controls={controls}
    aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={value + ' pixels'}
    title={label + ' · Double-click to reset'}
    onKeyDown={keydown} onDoubleClick={reset}
    onPointerDown={event => {
      if (event.button !== 0 || drag.current) return
      event.preventDefault()
      event.currentTarget.focus({ preventScroll: true })
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { origin: vertical ? event.clientX : event.clientY, value }
    }}
    onPointerMove={event => {
      if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
      const position = vertical ? event.clientX : event.clientY
      onResize(drag.current.value + (position - drag.current.origin) * direction)
    }}
    onLostPointerCapture={() => { drag.current = null }} />
}
