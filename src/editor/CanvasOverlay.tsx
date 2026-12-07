import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpToLine, Check, Copy, Link2, Trash2, Video } from 'lucide-react'
import { cameraDistance, type CameraPose } from '../cameraTrack'
import type { Coordinate } from '../map/geography'
import type { ImageAssets } from '../map/images'
import type { Project } from '../project'
import { routeTimeline, timecode } from '../timeline'
import {
  bringCanvasItemForward, canLinkSelectionToCue, clampCameraPose, collectCanvasHandles, duplicateCanvasItem,
  handleToSelection, hitTestCanvas, isHandleDraggable, linkCanvasItemToCue, type CanvasHandle,
} from './canvasActions'
import type { Selection } from './state/selection'

export type GuideMode = 'none' | 'safe' | 'crop916' | 'all'

type DragState = {
  handle: CanvasHandle
  startX: number
  startY: number
  curX: number
  curY: number
  moved: boolean
}

type OrbitDrag = {
  startX: number
  startY: number
  startPose: CameraPose
}

type ContextMenuState = {
  selection: NonNullable<Selection>
  label: string
  x: number
  y: number
}

function sameHandle(a: CanvasHandle, b: CanvasHandle) {
  if (a.kind !== b.kind) return false
  if (a.kind === 'waypoint' && b.kind === 'waypoint') {
    return a.legIndex === b.legIndex && a.pointIndex === b.pointIndex
  }
  if ((a.kind === 'arrow' || a.kind === 'strike' || a.kind === 'area' || a.kind === 'zone')
    && (b.kind === 'arrow' || b.kind === 'strike' || b.kind === 'area' || b.kind === 'zone')) {
    return a.id === b.id && a.pointIndex === b.pointIndex
  }
  if ('id' in a && 'id' in b) return a.id === b.id
  return false
}

export function CanvasOverlay({
  project, position, width, height, selection, guideMode, freeCameraPose, images,
  projectGround, pickGround,
  onSelect, onCanvasMove, onApplyProject, onDelete,
  onChangeFreeCamera, onCommitCameraPose, onCancelFreeCamera,
}: {
  project: Project
  position: number
  width: number
  height: number
  selection: Selection
  guideMode: GuideMode
  freeCameraPose?: CameraPose
  images: ImageAssets
  projectGround: (lon: number, lat: number) => { x: number, y: number } | undefined
  pickGround?: (x: number, y: number) => Coordinate | undefined
  onSelect: (next: Selection) => void
  onCanvasMove: (handle: CanvasHandle, nextCoord: Coordinate | undefined, deltaPct: { dx: number, dy: number }) => void
  onApplyProject: (next: Project, nextSelection?: Selection) => void
  onDelete: () => void
  onChangeFreeCamera: (pose: CameraPose) => void
  onCommitCameraPose: () => void
  onCancelFreeCamera: () => void
}) {
  const [drag, setDrag] = useState<DragState>()
  const [hover, setHover] = useState<CanvasHandle>()
  const [contextMenu, setContextMenu] = useState<ContextMenuState>()
  const orbitDrag = useRef<OrbitDrag | null>(null)
  const timeline = routeTimeline(project)

  const handles = useMemo(
    () => freeCameraPose ? [] : collectCanvasHandles(project, position, width, height, projectGround, images),
    [project, position, width, height, projectGround, images, freeCameraPose],
  )

  useEffect(() => {
    if (!contextMenu) return
    function close(event: Event) {
      if (event instanceof KeyboardEvent && event.key === 'Escape') setContextMenu(undefined)
      else if (event instanceof globalThis.PointerEvent && !(event.target as Element).closest('.canvas-context-menu')) {
        setContextMenu(undefined)
      }
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', close)
    }
  }, [contextMenu])

  function toStage(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: (event.clientX - rect.left) / Math.max(1, rect.width) * width,
      y: (event.clientY - rect.top) / Math.max(1, rect.height) * height,
    }
  }

  function constrainPoint(startX: number, startY: number, curX: number, curY: number, shiftKey: boolean) {
    if (!shiftKey) return { x: curX, y: curY }
    return Math.abs(curX - startX) >= Math.abs(curY - startY)
      ? { x: curX, y: startY }
      : { x: startX, y: curY }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    setContextMenu(undefined)
    if (freeCameraPose) {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      orbitDrag.current = { startX: event.clientX, startY: event.clientY, startPose: freeCameraPose }
      return
    }
    if (event.button !== 0) return
    const pt = toStage(event)
    const hit = hitTestCanvas(handles, pt.x, pt.y)
    if (!hit) {
      onSelect(undefined)
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({
      handle: hit,
      startX: pt.x,
      startY: pt.y,
      curX: pt.x,
      curY: pt.y,
      moved: false,
    })
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (freeCameraPose) {
      const start = orbitDrag.current
      if (!start) return
      const dx = event.clientX - start.startX
      const dy = event.clientY - start.startY
      if (event.shiftKey) {
        onChangeFreeCamera(clampCameraPose({
          ...start.startPose,
          target: start.startPose.target + dx * 0.0015,
        }))
      } else {
        onChangeFreeCamera(clampCameraPose({
          ...start.startPose,
          heading: start.startPose.heading - dx * 0.006,
          pitch: start.startPose.pitch - dy * 0.0045,
        }))
      }
      return
    }

    const pt = toStage(event)
    if (!drag) {
      const hit = hitTestCanvas(handles, pt.x, pt.y)
      setHover(hit)
      return
    }
    const dx = pt.x - drag.startX
    const dy = pt.y - drag.startY
    const moved = drag.moved || Math.hypot(dx, dy) >= 4
    const snapped = constrainPoint(drag.startX, drag.startY, pt.x, pt.y, event.shiftKey)
    setDrag({ ...drag, curX: snapped.x, curY: snapped.y, moved })
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (freeCameraPose) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
      orbitDrag.current = null
      return
    }
    if (!drag) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const finished = drag
    setDrag(undefined)
    const sel = handleToSelection(finished.handle)
    onSelect(sel)
    if (!finished.moved || !isHandleDraggable(finished.handle)) return

    const dx = finished.curX - finished.startX
    const dy = finished.curY - finished.startY
    if (finished.handle.kind === 'image') {
      onCanvasMove(finished.handle, undefined, { dx: dx / width * 100, dy: dy / height * 100 })
      return
    }
    if (!pickGround) return
    const targetStageX = finished.handle.x + dx
    const targetStageY = finished.handle.y + dy
    const coord = pickGround(targetStageX / width, targetStageY / height)
    if (coord) {
      onCanvasMove(finished.handle, coord, { dx: 0, dy: 0 })
    }
  }

  function handleWheel(event: WheelEvent<HTMLDivElement>) {
    if (!freeCameraPose) return
    event.preventDefault()
    const factor = Math.exp(event.deltaY * 0.0014)
    onChangeFreeCamera(clampCameraPose({
      ...freeCameraPose,
      distance: Math.max(cameraDistance.min, Math.min(cameraDistance.max, freeCameraPose.distance * factor)),
    }))
  }

  function handleContextMenu(event: React.MouseEvent<HTMLDivElement>) {
    if (freeCameraPose) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / Math.max(1, rect.width) * width
    const y = (event.clientY - rect.top) / Math.max(1, rect.height) * height
    const hit = hitTestCanvas(handles, x, y)
    if (!hit) {
      setContextMenu(undefined)
      return
    }
    const sel = handleToSelection(hit)
    onSelect(sel)
    setContextMenu({ selection: sel, label: hit.label, x: event.clientX, y: event.clientY })
  }

  const showSafe = guideMode === 'safe' || guideMode === 'all'
  const showCrop916 = (guideMode === 'crop916' || guideMode === 'all') && project.format !== 'portrait'
  const cropW = height * 9 / 16
  const cropX = (width - cropW) / 2

  const selectedHandles = handles.filter(h => {
    const sel = handleToSelection(h)
    return selection?.kind === sel.kind && selection.id === sel.id
  })

  const cursorStyle = freeCameraPose
    ? 'grab'
    : drag?.moved && isHandleDraggable(drag.handle)
      ? 'grabbing'
      : hover
        ? (isHandleDraggable(hover) ? 'move' : 'pointer')
        : 'default'

  const menuDup = contextMenu ? duplicateCanvasItem(project, contextMenu.selection) : undefined
  const menuForward = contextMenu ? bringCanvasItemForward(project, contextMenu.selection) : undefined
  const menuCanCue = contextMenu && canLinkSelectionToCue(contextMenu.selection) && (timeline?.cues.length ?? 0) > 0

  return (
    <>
      <div className="canvas-interactive-layer"
        style={{ cursor: cursorStyle }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { setDrag(undefined); orbitDrag.current = null }}
        onPointerLeave={() => setHover(undefined)}
        onWheel={handleWheel}
        onContextMenu={handleContextMenu}>

        <svg className="canvas-guides-svg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {showCrop916 && (
            <g className="guide-crop">
              <rect x={0} y={0} width={Math.max(0, cropX)} height={height} fill="rgba(4, 9, 15, 0.56)" />
              <rect x={cropX + cropW} y={0} width={Math.max(0, width - (cropX + cropW))} height={height} fill="rgba(4, 9, 15, 0.56)" />
              <rect x={cropX} y={1} width={cropW} height={height - 2} fill="none" stroke="#9ed4ff" strokeWidth={2} strokeDasharray="10 6" />
              <text x={cropX + 12} y={26} fill="#9ed4ff" fontSize={18} fontWeight={650}>9:16 VERTICAL CROP</text>
            </g>
          )}
          {showSafe && (
            <g className="guide-safe">
              <rect x={width * 0.05} y={height * 0.05} width={width * 0.9} height={height * 0.9}
                fill="none" stroke="rgba(145, 243, 203, 0.55)" strokeWidth={1.5} strokeDasharray="8 6" />
              <rect x={width * 0.1} y={height * 0.1} width={width * 0.8} height={height * 0.8}
                fill="none" stroke="rgba(255, 198, 129, 0.6)" strokeWidth={1.5} strokeDasharray="4 6" />
              <text x={width * 0.05 + 10} y={height * 0.05 + 22} fill="rgba(145, 243, 203, 0.85)" fontSize={16}>ACTION SAFE (90%)</text>
              <text x={width * 0.1 + 10} y={height * 0.1 + 22} fill="rgba(255, 198, 129, 0.88)" fontSize={16}>TITLE SAFE (80%)</text>
            </g>
          )}

          {!freeCameraPose && selectedHandles.map((handle, index) => {
            const activeDrag = drag && drag.moved && sameHandle(drag.handle, handle)
            const dx = activeDrag ? drag.curX - drag.startX : 0
            const dy = activeDrag ? drag.curY - drag.startY : 0
            if (handle.kind === 'image') {
              return (
                <rect key={'sel-' + index} x={handle.x + dx} y={handle.y + dy} width={handle.width} height={handle.height}
                  fill="rgba(145, 243, 203, 0.08)" stroke="#91f3cb" strokeWidth={2.5} strokeDasharray="8 5" />
              )
            }
            const r = handle.kind === 'arrow' || handle.kind === 'waypoint' || handle.kind === 'area' || handle.kind === 'zone' ? 9 : 11
            return (
              <g key={'sel-' + index}>
                <circle cx={handle.x + dx} cy={handle.y + dy} r={r}
                  fill={isHandleDraggable(handle) ? 'rgba(145, 243, 203, 0.25)' : 'rgba(255, 198, 129, 0.18)'}
                  stroke={isHandleDraggable(handle) ? '#91f3cb' : '#ffc681'} strokeWidth={2.5} />
              </g>
            )
          })}

          {!freeCameraPose && hover && !drag && (() => {
            if (hover.kind === 'image') {
              return <rect x={hover.x} y={hover.y} width={hover.width} height={hover.height}
                fill="none" stroke="rgba(158, 212, 255, 0.7)" strokeWidth={2} />
            }
            return <circle cx={hover.x} cy={hover.y} r={13}
              fill="none" stroke="rgba(158, 212, 255, 0.75)" strokeWidth={2} />
          })()}
        </svg>
      </div>

      {freeCameraPose && createPortal(
        <div className="canvas-orbit-bar" role="region" aria-label="Camera orbit controls">
          <span className="orbit-bar-hint"><Video size={14} /> Drag to orbit/tilt · Shift+drag to pan · Scroll to zoom</span>
          <div className="orbit-bar-actions">
            <button type="button" className="export-button" onClick={onCommitCameraPose}>
              <Check size={14} /> Set keyframe at {timecode(position)}
            </button>
            <button type="button" className="secondary-button" onClick={onCancelFreeCamera}>Done</button>
          </div>
        </div>,
        document.body,
      )}

      {contextMenu && createPortal(
        <div className="canvas-context-menu" role="menu" aria-label={contextMenu.label + ' actions'}
          style={{ left: Math.min(window.innerWidth - 210, contextMenu.x), top: Math.min(window.innerHeight - 240, contextMenu.y) }}>
          <div className="context-menu-title">{contextMenu.label}</div>
          {menuDup && (
            <button type="button" role="menuitem" onClick={() => {
              onApplyProject(menuDup.project, menuDup.selection)
              setContextMenu(undefined)
            }}><Copy size={13} /> Duplicate</button>
          )}
          {menuForward && (
            <button type="button" role="menuitem" onClick={() => {
              onApplyProject(menuForward)
              setContextMenu(undefined)
            }}><ArrowUpToLine size={13} /> Bring forward</button>
          )}
          {menuCanCue && timeline?.cues.map(cue => (
            <button key={cue.id} type="button" role="menuitem" onClick={() => {
              const linked = linkCanvasItemToCue(project, contextMenu.selection, cue.id)
              if (linked) onApplyProject(linked)
              setContextMenu(undefined)
            }}><Link2 size={13} /> Link to {cue.name}</button>
          ))}
          <hr />
          <button type="button" role="menuitem" className="danger-item" onClick={() => {
            onDelete()
            setContextMenu(undefined)
          }}><Trash2 size={13} /> Delete</button>
        </div>,
        document.body,
      )}
    </>
  )
}
