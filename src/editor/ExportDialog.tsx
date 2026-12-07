import { useState } from 'react'
import { ArrowDownToLine, BookmarkPlus, Film, Layers, Package, Save, X } from 'lucide-react'
import { fileStem, formats, fps, projectName, type Format, type Project } from '../project'
import { frameCount, routeTimeline, timecode } from '../timeline'
import type { ExportKind } from './hooks/useExport'

const platformPresets: { label: string, sub: string, format: Format }[] = [
  { label: 'YouTube', sub: '16:9 · 1920×1080', format: 'landscape' },
  { label: 'Shorts / TikTok', sub: '9:16 · 1080×1920', format: 'portrait' },
  { label: 'Instagram', sub: '4:5 · 1080×1350', format: 'social' },
  { label: 'Square', sub: '1:1 · 1080×1080', format: 'square' },
]

export function ExportDialog({
  project, busy, progress, canExport, exportKind,
  onClose, onChangeFormat, onStartExport, onCancelExport, onSaveFile, onSaveTemplate,
}: {
  project: Project
  busy: boolean
  progress: number
  canExport: boolean
  exportKind?: ExportKind
  onClose: () => void
  onChangeFormat: (format: Format) => void
  onStartExport: (kind: ExportKind) => void
  onCancelExport: () => void
  onSaveFile: () => void
  onSaveTemplate: (name: string) => void
}) {
  const [selectedKind, setSelectedKind] = useState<ExportKind>(exportKind ?? 'mp4')
  const [tplName, setTplName] = useState(() => projectName(project))
  const [tplSaved, setTplSaved] = useState(false)

  const frames = frameCount(project)
  const { width, height } = formats[project.format]
  const stem = fileStem(project)
  const cuesCount = routeTimeline(project)?.cues.length ?? 0
  const hasSource = project.overlays.some(o => o.kind === 'source' && o.text.trim())
    || project.zones.some(z => z.source.trim())
    || Boolean(project.editorial.disclaimer.trim())
  const blockedByAttribution = selectedKind === 'pack' && project.editorial.requireSourceInPack && !hasSource

  const fileList = selectedKind === 'mp4'
    ? [`${stem}-${project.format}.mp4`]
    : selectedKind === 'pack'
      ? [
          `${cuesCount + 1} cue-split MP4 clip(s) in Map/`,
          ...(project.images.length ? [`${project.images.length} image overlay PNG(s)`] : []),
          'timing.csv · START-HERE.txt',
          `${stem}.route.json`,
        ]
      : [
          `Overlays-PNG/frame-0001.png … frame-${String(frames).padStart(4, '0')}.png`,
          'README.txt',
          `${stem}.route.json`,
        ]

  return (
    <div className="modal-backdrop" role="presentation"
      onClick={event => { if (!busy && event.target === event.currentTarget) onClose() }}>
      <dialog open className="export-dialog" aria-labelledby="export-dialog-title">
        <div className="dialog-head">
          <div>
            <h2 id="export-dialog-title">Export &amp; share</h2>
            <p className="wizard-sub">{projectName(project)}</p>
          </div>
          <button type="button" className="icon-button" disabled={busy} aria-label="Close export dialog" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <section className="export-section">
          <h3>Platform preset</h3>
          <div className="export-presets" role="group" aria-label="Platform aspect ratio preset">
            {platformPresets.map(p => (
              <button key={p.format} type="button" className="preset-pill" disabled={busy}
                aria-pressed={project.format === p.format}
                onClick={() => onChangeFormat(p.format)}>
                <strong>{p.label}</strong>
                <small>{p.sub}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="export-section">
          <h3>Output format</h3>
          <div className="export-formats" role="radiogroup" aria-label="Output format">
            <button type="button" role="radio" aria-checked={selectedKind === 'mp4'} disabled={busy}
              className="export-format-card" onClick={() => setSelectedKind('mp4')}>
              <Film size={17} />
              <span><strong>MP4 Video</strong><small>Single H.264 clip ready for any editor</small></span>
            </button>
            <button type="button" role="radio" aria-checked={selectedKind === 'pack'} disabled={busy}
              className="export-format-card" onClick={() => setSelectedKind('pack')}>
              <Package size={17} />
              <span><strong>CapCut Edit Pack</strong><small>Cue-split clips, overlays &amp; timing sheet</small></span>
            </button>
            <button type="button" role="radio" aria-checked={selectedKind === 'alpha'} disabled={busy}
              className="export-format-card" onClick={() => setSelectedKind('alpha')}>
              <Layers size={17} />
              <span><strong>Transparent Overlays</strong><small>PNG alpha sequence (arrows, zones, labels, HUD)</small></span>
            </button>
          </div>
        </section>

        <section className="export-summary">
          <div className="export-specs">
            <span>{width} × {height}</span>
            <span>·</span>
            <span>{fps} fps</span>
            <span>·</span>
            <span>{timecode(frames)} ({frames} frames)</span>
          </div>
          <ul className="export-file-list">
            {fileList.map(item => <li key={item}>{item}</li>)}
          </ul>
          {blockedByAttribution && (
            <p className="export-warning" role="alert">
              Source attribution is required before CapCut export. Add a Source credit overlay, zone source, or editorial disclaimer.
            </p>
          )}
        </section>

        {busy && (
          <div className="export-progress-box" role="status" aria-live="polite">
            <div className="export-progress-head">
              <span>Rendering {exportKind === 'pack' ? 'CapCut pack' : exportKind === 'alpha' ? 'transparent PNGs' : 'MP4 video'}…</span>
              <strong>{Math.floor(progress * 100)}%</strong>
            </div>
            <div className="export-progress-bar">
              <div className="export-progress-fill" style={{ width: Math.round(progress * 100) + '%' }} />
            </div>
          </div>
        )}

        <div className="export-footer">
          <div className="export-secondary-actions">
            <button type="button" className="secondary-button" disabled={busy} onClick={() => { onClose(); onSaveFile() }}>
              <Save size={14} /> Save .route.json
            </button>
            <form className="export-template-form" onSubmit={event => {
              event.preventDefault()
              onSaveTemplate(tplName)
              setTplSaved(true)
            }}>
              <input type="text" maxLength={64} aria-label="Template name" value={tplName}
                disabled={busy} onChange={event => { setTplName(event.target.value); setTplSaved(false) }} />
              <button type="submit" className="secondary-button" disabled={busy}>
                <BookmarkPlus size={14} /> {tplSaved ? 'Saved' : 'Save template'}
              </button>
            </form>
          </div>

          {busy ? (
            <button type="button" className="secondary-button danger-btn" onClick={onCancelExport}>
              Cancel render
            </button>
          ) : (
            <button type="button" className="export-button" disabled={!canExport || blockedByAttribution}
              onClick={() => onStartExport(selectedKind)}>
              <ArrowDownToLine size={15} /> Start export
            </button>
          )}
        </div>
      </dialog>
    </div>
  )
}
