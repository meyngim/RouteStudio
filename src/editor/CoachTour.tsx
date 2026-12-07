import { useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react'

const tourStorageKey = 'route-studio.tour.v1'

export function shouldShowCoachTour() {
  try {
    return localStorage.getItem(tourStorageKey) !== 'done'
  } catch {
    return false
  }
}

export function markCoachTourDone() {
  try {
    localStorage.setItem(tourStorageKey, 'done')
  } catch { /* ignore storage failure */ }
}

const steps = [
  {
    title: '1. Layers & News Toolkit',
    body: 'Manage Places, Routes, Camera moves, Effects, and News layers (advance arrows, strike rings, control zones, range rings, unit symbols, and GeoJSON/KML/CSV imports) from the left panel.',
  },
  {
    title: '2. Direct Canvas Editing',
    body: 'Click any pin, label, image, strike, zone corner, or arrow vertex directly on the preview to select or drag it. Hold Shift to lock to horizontal or vertical movement, and right-click for quick actions.',
  },
  {
    title: '3. Camera View & Safe Guides',
    body: 'Use Orbit Camera View in the canvas toolbar to pan/tilt freely and capture keyframes from your view. Toggle Safe Area & 9:16 guides to frame Shorts/TikTok alongside YouTube 16:9.',
  },
  {
    title: '4. Unified Pro Timeline',
    body: 'Drag clips to move, drag edges to trim, drag keyframe diamonds on Camera, Ctrl/⌘ + scroll to zoom to frame level, and click Detect pauses when a voiceover is loaded.',
  },
  {
    title: '5. Export & Channel Looks',
    body: 'Save your channel palette & credit as a Brand Kit under Scene settings, and export H.264 MP4, CapCut edit packs with source citations, or transparent PNG overlay sequences.',
  },
] as const

export function CoachTour({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const step = steps[index]
  const isLast = index === steps.length - 1

  function finish() {
    markCoachTourDone()
    onClose()
  }

  return (
    <div className="coach-tour-card" role="dialog" aria-label="Quick tour">
      <div className="coach-tour-head">
        <span className="coach-tour-badge"><Sparkles size={13} /> Quick Tour · {index + 1} / {steps.length}</span>
        <button type="button" className="icon-button" aria-label="Skip tour" onClick={finish}>
          <X size={14} />
        </button>
      </div>
      <h3>{step.title}</h3>
      <p>{step.body}</p>
      <div className="coach-tour-footer">
        <button type="button" className="secondary-button" onClick={finish}>Skip</button>
        <div className="coach-tour-nav">
          <button type="button" className="secondary-button" disabled={index === 0}
            onClick={() => setIndex(i => Math.max(0, i - 1))}>
            <ArrowLeft size={13} /> Back
          </button>
          {isLast ? (
            <button type="button" className="export-button" onClick={finish}>
              <Check size={13} /> Done
            </button>
          ) : (
            <button type="button" className="export-button" onClick={() => setIndex(i => Math.min(steps.length - 1, i + 1))}>
              Next <ArrowRight size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
