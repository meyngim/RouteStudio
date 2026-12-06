import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, Clapperboard, FolderOpen, Globe2, Pause, Play, RotateCcw, Save } from 'lucide-react'
import {
  activeStops, downloadFile, fileStem, formats, labelsForStops, loadProject, parseProject, presets,
  projectName, saveProject, type City, type Project,
} from '../project'
import { fps, frameCount, resizeTimeline, routeLegCount, timecode, type Timeline } from '../timeline'
import type { Flight } from '../map/flight'
import { CityPicker } from './CityPicker'
import { Controls } from './Controls'
import { NarrationPanel, scheduleNarration, useNarration } from './Narration'
import { TimelineEditor } from './Timeline'

export function Studio() {
  const frame = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const openFile = useRef<HTMLInputElement>(null)
  const map = useRef<Flight | null>(null)
  const projectRef = useRef<Project>(null)
  const time = useRef(0)
  const [project, setProject] = useState(loadProject)
  const [history, setHistory] = useState<{ past: Project['timeline'][], future: Project['timeline'][] }>({ past: [], future: [] })
  const [position, setPosition] = useState(0)
  const [scale, setScale] = useState(0)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [mapError, setMapError] = useState('')
  const [message, setMessage] = useState('')
  const [localSaved, setLocalSaved] = useState(true)
  const [download, setDownload] = useState<{ url: string, name: string }>()
  const [pickerIndex, setPickerIndex] = useState<number>()
  const voiceover = useNarration()
  const { audio, narration } = voiceover
  const { width, height, label } = formats[project.format]
  const frames = frameCount(project)
  const lastFrame = frames - 1
  const voiceoverStart = Math.min(project.narrationStart, lastFrame)
  const routeKey = JSON.stringify([project.preset, activeStops(project)])

  useEffect(() => {
    projectRef.current = project
    setLocalSaved(saveProject(project))
  }, [project])

  useEffect(() => {
    let disposed = false
    let current: Flight | undefined
    setMapError('')
    setReady(false)
    setPlaying(false)
    time.current = 0
    setPosition(0)
    void import('../map/flight').then(async ({ createFlight }) => {
      if (disposed) return
      current = createFlight(host.current!, overlay.current!, projectRef.current!)
      map.current = current
      await current.warmUp(() => current!.draw(0, projectRef.current!))
      if (!disposed) setReady(true)
    }).catch(error => {
      if (!disposed) setMapError(error instanceof Error ? error.message : 'The 3D map could not start in this browser.')
    })
    return () => {
      disposed = true
      current?.destroy()
      map.current = null
    }
  }, [routeKey])

  useEffect(() => {
    const element = frame.current!
    const observer = new ResizeObserver(() => setScale(Math.min(element.clientWidth / width, element.clientHeight / height)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [width, height])

  useEffect(() => {
    const current = map.current
    if (!ready || busy || !playing || !current) return
    let request: number
    const from = time.current
    const start = performance.now()
    const device = narration ? audio.current : null
    const scheduled = device && narration
      ? scheduleNarration(device.context, device.gain, narration.buffer, from / fps, voiceoverStart / fps, frames / fps)
      : null

    function tick(now: number) {
      const elapsed = device && scheduled ? device.context.currentTime - scheduled.origin : (now - start) / 1000
      const next = Math.min(lastFrame, from + Math.max(0, Math.floor(elapsed * fps)))
      if (elapsed >= (frames - from) / fps) {
        if (time.current !== lastFrame) {
          time.current = lastFrame
          setPosition(lastFrame)
        }
        setPlaying(false)
        return
      }
      if (next === time.current) {
        request = requestAnimationFrame(tick)
        return
      }
      time.current = next
      setPosition(next)
      try {
        current!.draw(next, project)
      } catch {
        setMapError('The 3D map could not render this route.')
        setReady(false)
        setPlaying(false)
        return
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(request)
      scheduled?.stop()
    }
  }, [project, ready, busy, playing, lastFrame, audio, narration, voiceoverStart, frames])

  useEffect(() => {
    const current = map.current
    if (!ready || busy || playing || !current) return
    const deadline = performance.now() + 15000
    let request: number
    function renderStill() {
      try {
        current!.draw(position, project)
        if (!current!.isSettled() && performance.now() < deadline) request = requestAnimationFrame(renderStill)
      } catch {
        setMapError('The 3D map could not render this view.')
        setReady(false)
      }
    }
    renderStill()
    return () => cancelAnimationFrame(request)
  }, [project, ready, busy, playing, position])

  useEffect(() => () => {
    if (download) URL.revokeObjectURL(download.url)
  }, [download])

  function seek(next: number) {
    setPlaying(false)
    const frame = Math.max(0, Math.min(next, lastFrame))
    time.current = frame
    setPosition(frame)
  }

  function togglePlayback() {
    if (playing) {
      setPlaying(false)
      return
    }
    if (time.current >= lastFrame) seek(0)
    const context = narration && audio.current?.context
    if (context) void context.resume().catch(() => {
      setPlaying(false)
      setMessage('Couldn’t start audio playback. Try playing again.')
    })
    setPlaying(true)
  }

  function apply(next: Project, previewFrame = time.current) {
    const frame = Math.max(0, Math.min(previewFrame, frameCount(next) - 1))
    setPlaying(false)
    time.current = frame
    setPosition(frame)
    setDownload(undefined)
    setMessage('')
    setProject(next)
  }

  function change(next: Partial<Project>, previewTime?: number) {
    if (!Object.keys(next).length && previewTime !== undefined) {
      seek(Math.round(previewTime * fps))
      return
    }
    const updated = { ...project, ...next }
    if (next.stops) updated.labels = labelsForStops(updated.labels, next.stops)
    if (updated.preset !== 'reveal' && updated.timeline && (next.stops || next.preset)) {
      updated.timeline = resizeTimeline(updated.timeline, routeLegCount(updated))
    }
    if (next.stops || (next.preset && next.preset !== project.preset)) {
      setHistory({ past: [], future: [] })
    }
    apply(updated, previewTime === undefined ? undefined : Math.round(previewTime * fps))
  }

  function changeTimeline(timeline: Timeline | null, previewFrame?: number) {
    setHistory({ past: [...history.past.slice(-49), project.timeline], future: [] })
    apply({ ...project, timeline }, previewFrame)
  }

  function undoTimeline() {
    if (!history.past.length) return
    apply({ ...project, timeline: history.past.at(-1)! })
    setHistory({ past: history.past.slice(0, -1), future: [project.timeline, ...history.future] })
  }

  function redoTimeline() {
    if (!history.future.length) return
    apply({ ...project, timeline: history.future[0] })
    setHistory({ past: [...history.past, project.timeline], future: history.future.slice(1) })
  }

  function chooseCity(city: City) {
    if (pickerIndex === undefined) return
    const stops = [...project.stops]
    stops[pickerIndex] = city
    change({ stops })
    setPickerIndex(undefined)
  }

  async function importProject(file: File) {
    try {
      if (file.size > 64 * 1024) throw new Error('This is too large to be a Route Studio project file.')
      apply(parseProject(await file.text()), 0)
      voiceover.clear()
      setHistory({ past: [], future: [] })
      setMessage('Project opened.')
    } catch {
      setMessage('Couldn’t open that file. Choose a Route Studio project JSON.')
    }
  }

  function exportProject() {
    const file = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' })
    const url = downloadFile(file, fileStem(project) + '.route.json')
    window.setTimeout(() => URL.revokeObjectURL(url), 30000)
    setMessage('Project file saved.')
  }

  async function downloadVideo() {
    if (!map.current || !overlay.current || busy) return
    const current = map.current
    const canvas = overlay.current
    setPlaying(false)
    setBusy(true)
    setProgress(0)
    setMessage('')
    setDownload(undefined)
    try {
      const { exportFlight } = await import('../map/export')
      const clip = await exportFlight(current, canvas, project, setProgress)
      const name = fileStem(project) + '-' + project.format + '.mp4'
      const url = downloadFile(clip, name)
      setDownload({ url, name })
      setMessage('MP4 ready to import into CapCut.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The export failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><Globe2 size={23} /></span> Route Studio</div>
        <div className="project-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={() => openFile.current?.click()}><FolderOpen size={17} /> Open project</button>
          <button type="button" className="secondary-button" disabled={busy} onClick={exportProject}><Save size={17} /> Save project</button>
          <input ref={openFile} hidden type="file" accept=".json,application/json" aria-label="Open project file" onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file && !busy) void importProject(file)
          }} />
        </div>
      </header>

      <section className="workspace" aria-label="Map animation project">
        <div className="project">
          <div className="project-title">
            <div className="project-kicker"><Clapperboard size={15} /> {presets[project.preset].label}</div>
            <h1>{projectName(project)}</h1>
          </div>
          <button type="button" className="export-button" disabled={!ready || busy} onClick={downloadVideo}><ArrowDownToLine size={19} /> {busy ? 'Rendering… ' + Math.floor(progress * 100) + '%' : 'Download MP4'}</button>
        </div>

        <div className="editor">
          <div className="preview-column">
            <section className="preview card" aria-label="Animation preview">
              <div className="panel-bar"><h2>Preview</h2><span>{label} <i /> 1080p</span></div>
              <div className="viewport" ref={frame}>
                <div className="stage" style={{ width, height, transform: 'translate(-50%, -50%) scale(' + scale + ')' }}>
                  <div className="globe" ref={host} />
                  <canvas className="overlay" ref={overlay} width={width} height={height} />
                </div>
                {!ready && <div className="loading" role="status">{mapError || 'Loading the 3D map…'}</div>}
                {busy && <div className="loading" role="status">Rendering video · {Math.floor(progress * 100)}%</div>}
              </div>
              <div className="transport">
                <button type="button" className="play" aria-label={playing ? 'Pause' : 'Play'} disabled={!ready || busy} onClick={togglePlayback}>{playing ? <Pause size={19} /> : <Play size={19} />}</button>
                <button type="button" className="reset" aria-label="Restart" title="Restart" disabled={!ready || busy} onClick={() => seek(0)}><RotateCcw size={17} /></button>
                <input aria-label="Playback position" type="range" min={0} max={lastFrame} step={1} value={position} disabled={!ready || busy}
                  onChange={event => seek(Number(event.target.value))} style={{ '--played': position / lastFrame * 100 + '%' } as React.CSSProperties} />
                <output>{timecode(position)} <span>/ {timecode(frames)}</span></output>
              </div>
              {message && <p className="status export-status" role="status">{message} {download && <a href={download.url} download={download.name}>Download again</a>}</p>}
            </section>
            <NarrationPanel track={voiceover} start={voiceoverStart} ready={ready} busy={busy}
              frames={frames} position={position} onSeek={seek} playing={playing} onPlay={togglePlayback}
              onOffset={narrationStart => apply({ ...project, narrationStart }, narrationStart)} />
            <TimelineEditor key={routeKey} project={project} position={position} ready={ready} busy={busy}
              onSeek={seek} onChange={changeTimeline} onUndo={undoTimeline} onRedo={redoTimeline}
              canUndo={history.past.length > 0} canRedo={history.future.length > 0} />
          </div>

          <Controls project={project} busy={busy} onChange={change} onPick={setPickerIndex}
            onRemove={index => change({ stops: project.stops.filter((_, i) => i !== index) })} />
        </div>

        <footer>
          <span>{localSaved ? 'Project saved on this device' : 'Browser storage unavailable · use Save project'}</span>
          <span>Map data by Natural Earth · Flags by <a href="https://github.com/jdecked/twemoji">Twemoji</a> and <a href="https://github.com/lipis/flag-icons">Flag Icons</a></span>
        </footer>
      </section>
      {pickerIndex !== undefined && (
        <CityPicker title={pickerIndex === project.stops.length ? 'Add a stop' : 'Choose a city'}
          unavailable={new Set(project.stops.filter((_, index) => index !== pickerIndex).map(city => city.id))}
          onSelect={chooseCity} onClose={() => setPickerIndex(undefined)} />
      )}
    </main>
  )
}
