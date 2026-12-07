import { Crosshair, HelpCircle, ImagePlus, Layers3, MapPin, MousePointer2, MoveUpRight, Navigation, Orbit, PanelLeft, PanelRight, PanelTop, Scan, Type, X } from 'lucide-react'
import type { GuideMode } from './CanvasOverlay'
import type { SketchRequest } from './RegionSketch'

export function CanvasToolbar({
  ready, busy, isGlobe, canOrbit, cameraOrbitMode, guideMode, sketch, leftCollapsed, rightCollapsed, statusLabel,
  onSelectTool, onAddPlace, onAddText, onAddMotion, onAddArrow, onAddStrike, onAddArea, onAddImage,
  onToggleCameraOrbit, onToggleGuides,
  onToggleLeft, onToggleRight, onResetLayout, onOpenHelp,
}: {
  ready: boolean
  busy: boolean
  isGlobe: boolean
  canOrbit: boolean
  cameraOrbitMode: boolean
  guideMode: GuideMode
  sketch?: SketchRequest
  leftCollapsed: boolean
  rightCollapsed: boolean
  statusLabel?: string
  onSelectTool: () => void
  onAddPlace: () => void
  onAddText: () => void
  onAddMotion: () => void
  onAddArrow: () => void
  onAddStrike: () => void
  onAddArea: () => void
  onAddImage: () => void
  onToggleCameraOrbit: () => void
  onToggleGuides: () => void
  onToggleLeft: () => void
  onToggleRight: () => void
  onResetLayout: () => void
  onOpenHelp: () => void
}) {
  const hasSketch = Boolean(sketch)
  const tool = sketch?.kind
  const disabledTools = !ready || busy

  return (
    <div className="canvas-toolbar" role="toolbar" aria-label="Canvas tools">
      <div className="canvas-tools" role="group" aria-label="Map tools">
        <button type="button" className="tool-btn" aria-pressed={!hasSketch} title="Select (Esc)"
          onClick={onSelectTool}>
          <MousePointer2 size={14} /><span>Select</span>
        </button>
        <button type="button" className="tool-btn" aria-pressed={tool === 'stop'} disabled={busy}
          title="Add or pick a place" onClick={onAddPlace}>
          <MapPin size={14} /><span>Place</span>
        </button>
        <button type="button" className="tool-btn" aria-pressed={tool === 'annotation'} disabled={disabledTools}
          title="Place map text" onClick={onAddText}>
          <Type size={14} /><span>Text</span>
        </button>
        <button type="button" className="tool-btn" aria-pressed={tool === 'path'} disabled={disabledTools}
          title="Draw motion path" onClick={onAddMotion}>
          <Navigation size={14} /><span>Motion</span>
        </button>
        <button type="button" className="tool-btn" aria-pressed={tool === 'arrow'} disabled={disabledTools}
          title="Draw advance arrow" onClick={onAddArrow}>
          <MoveUpRight size={14} /><span>Arrow</span>
        </button>
        <button type="button" className="tool-btn" aria-pressed={tool === 'strike'} disabled={disabledTools}
          title="Place strike markers" onClick={onAddStrike}>
          <Crosshair size={14} /><span>Strike</span>
        </button>
        <button type="button" className="tool-btn" aria-pressed={hasSketch && !tool} disabled={disabledTools || !isGlobe}
          title={isGlobe ? 'Draw raised area on 3D Globe' : 'Switch to 3D Globe to draw raised areas'}
          onClick={onAddArea}>
          <Layers3 size={14} /><span>Area</span>
        </button>
        <button type="button" className="tool-btn" disabled={busy}
          title="Import image overlay" onClick={onAddImage}>
          <ImagePlus size={14} /><span>Image</span>
        </button>
      </div>

      {statusLabel && <span className="canvas-mode-pill">{statusLabel}</span>}

      <div className="canvas-view-actions">
        <button type="button" className="icon-button" aria-pressed={cameraOrbitMode}
          disabled={!canOrbit || !ready || busy || Boolean(sketch)}
          title="Orbit camera & set keyframe from view" aria-label="Orbit camera and set keyframe from view"
          onClick={onToggleCameraOrbit}>
          <Orbit size={15} />
        </button>
        <button type="button" className="icon-button" aria-pressed={guideMode !== 'none'}
          title={`Guides: ${guideMode === 'none' ? 'Off' : guideMode === 'safe' ? 'Safe areas' : guideMode === 'crop916' ? '9:16 crop' : 'All'} (click to cycle)`}
          aria-label="Toggle safe-area and 9:16 crop guides"
          onClick={onToggleGuides}>
          <Scan size={15} />
        </button>
        <button type="button" className="icon-button" aria-pressed={!leftCollapsed}
          title="Toggle Layers ([)" aria-label="Toggle Layers panel" onClick={onToggleLeft}>
          <PanelLeft size={15} />
        </button>
        <button type="button" className="icon-button" aria-pressed={!rightCollapsed}
          title="Toggle Inspector (])" aria-label="Toggle Inspector panel" onClick={onToggleRight}>
          <PanelRight size={15} />
        </button>
        <button type="button" className="icon-button" title="Reset panel sizes" aria-label="Reset panel sizes" onClick={onResetLayout}>
          <PanelTop size={15} />
        </button>
        <button type="button" className="icon-button" title="Keyboard shortcuts & credits (?)" aria-label="Keyboard shortcuts and credits" onClick={onOpenHelp}>
          <HelpCircle size={15} />
        </button>
      </div>
    </div>
  )
}

const shortcuts = [
  ['Space', 'Play / pause'],
  ['← / →', 'Step 1 frame back or forward'],
  ['M', 'Add cue at playhead'],
  ['⌘Z / Ctrl+Z', 'Undo'],
  ['⌘⇧Z / Ctrl+Y', 'Redo'],
  ['⌘D / Ctrl+D', 'Duplicate selected item'],
  ['Shift + drag', 'Constrain canvas move to axis'],
  ['Alt + drag', 'Disable timeline snapping'],
  ['[', 'Toggle Layers panel'],
  [']', 'Toggle Inspector panel'],
  ['Del / Backspace', 'Remove selected item'],
  ['Esc', 'Cancel drawing or clear selection'],
  ['?', 'Open this reference'],
] as const

export function ShortcutsModal({ onClose, onStartTour }: { onClose: () => void, onStartTour: () => void }) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
      <dialog open className="shortcuts-dialog" aria-labelledby="shortcuts-title">
        <div className="dialog-head">
          <h2 id="shortcuts-title">Keyboard shortcuts &amp; credits</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <dl className="shortcut-list">
          {shortcuts.map(([key, desc]) => (
            <div key={key} className="shortcut-row">
              <dt><kbd>{key}</kbd></dt>
              <dd>{desc}</dd>
            </div>
          ))}
        </dl>
        <div className="dialog-actions-row">
          <button type="button" className="secondary-button" onClick={() => { onClose(); onStartTour() }}>
            Start quick tour
          </button>
        </div>
        <p className="dialog-credits">
          Map data by Natural Earth · Flags by <a href="https://github.com/jdecked/twemoji" target="_blank" rel="noreferrer">Twemoji</a> and <a href="https://github.com/lipis/flag-icons" target="_blank" rel="noreferrer">Flag Icons</a>
        </p>
      </dialog>
    </div>
  )
}
