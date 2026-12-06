import { useEffect, useRef, useState } from 'react'
import { AudioLines, Trash2, Volume2, VolumeX } from 'lucide-react'
import { fps, maxTimelineFrames, parseTimecode, timecode } from '../timeline'

const peaksPerSecond = 120
const maxFileBytes = 25 * 1024 * 1024
const peakDuration = maxTimelineFrames / fps

type Narration = {
  name: string
  buffer: AudioBuffer
  peaks: Float32Array
}

function waveform(buffer: AudioBuffer) {
  const count = Math.ceil(Math.min(buffer.duration, peakDuration) * peaksPerSecond)
  const peaks = new Float32Array(count)
  const stride = buffer.sampleRate / peaksPerSecond
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const samples = buffer.getChannelData(channel)
    for (let bar = 0; bar < count; bar += 1) {
      const end = Math.min(samples.length, Math.floor((bar + 1) * stride))
      let peak = peaks[bar]
      for (let sample = Math.floor(bar * stride); sample < end; sample += 1) {
        peak = Math.max(peak, Math.abs(samples[sample]))
      }
      peaks[bar] = peak
    }
  }
  return peaks
}

export function useNarration() {
  const audio = useRef<{ context: AudioContext, gain: GainNode }>(null)
  const request = useRef(0)
  const [narration, setNarration] = useState<Narration>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [muted, setMuted] = useState(false)

  useEffect(() => () => {
    request.current += 1
    const current = audio.current
    audio.current = null
    if (current) void current.context.close()
  }, [])

  async function open(file: File) {
    const id = ++request.current
    setError('')
    setLoading(true)
    try {
      if (file.size > maxFileBytes) throw new Error('Choose an audio file up to 25 MB.')
      if (!audio.current) {
        const context = new AudioContext()
        const gain = context.createGain()
        gain.gain.value = muted ? 0 : 1
        gain.connect(context.destination)
        audio.current = { context, gain }
      }
      const { context } = audio.current
      const buffer = await context.decodeAudioData(await file.arrayBuffer())
      if (id === request.current) setNarration({ name: file.name, buffer, peaks: waveform(buffer) })
    } catch (error) {
      if (id === request.current) {
        setError(file.size > maxFileBytes && error instanceof Error ? error.message
          : 'Couldn’t read that audio. Try a WAV, MP3, or M4A file.')
      }
    } finally {
      if (id === request.current) setLoading(false)
    }
  }

  function clear() {
    request.current += 1
    setNarration(undefined)
    setLoading(false)
    setError('')
  }

  function toggleMute() {
    const next = !muted
    if (audio.current) audio.current.gain.gain.value = next ? 0 : 1
    setMuted(next)
  }

  return { audio, narration, loading, error, open, clear, muted, toggleMute }
}

export function scheduleNarration(context: AudioContext, gain: GainNode, buffer: AudioBuffer,
  from: number, start: number, end: number) {
  // The map and audio read the same clock, including any silent lead-in.
  const origin = context.currentTime + 0.04
  const offset = Math.max(0, from - start)
  const delay = Math.max(0, start - from)
  const duration = Math.min(buffer.duration - offset, end - from - delay)
  if (duration <= 0) return { origin, stop() {} }
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(gain)
  source.start(origin + delay, offset, duration)
  return { origin, stop: () => { source.stop(); source.disconnect() } }
}

function Waveform({ narration, start, frames }: { narration: Narration, start: number, frames: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    function draw() {
      const width = Math.round(element.clientWidth * window.devicePixelRatio)
      const height = Math.round(element.clientHeight * window.devicePixelRatio)
      element.width = width
      element.height = height
      const context = element.getContext('2d')!
      const first = start / frames * width
      const span = narration.buffer.duration * fps / frames * width
      context.fillStyle = '#203f38'
      context.fillRect(first, 0, span, height)
      context.fillStyle = '#91f3cb'
      const barWidth = Math.max(1, Math.round(window.devicePixelRatio))
      const columns = Math.min(width, first + span)
      const peaksPerPixel = frames / fps * peaksPerSecond / Math.max(1, width)
      for (let x = first; x < columns; x += 2 * barWidth) {
        const begin = Math.floor((x - first) * peaksPerPixel)
        const end = Math.min(narration.peaks.length, Math.ceil(begin + 2 * barWidth * peaksPerPixel))
        let peak = 0
        for (let index = begin; index < end; index += 1) peak = Math.max(peak, narration.peaks[index])
        const barHeight = Math.max(barWidth, Math.min(height * .86, peak * height * .86))
        context.fillRect(x, (height - barHeight) / 2, barWidth, barHeight)
      }
    }
    const observer = new ResizeObserver(draw)
    observer.observe(element)
    return () => observer.disconnect()
  }, [narration, start, frames])
  return <canvas ref={canvas} aria-hidden="true" />
}

export function NarrationPanel({ track, start, frames, position, ready, busy, onSeek, onOffset, onPlay, playing }: {
  track: ReturnType<typeof useNarration>, start: number, frames: number, position: number,
  ready: boolean, busy: boolean, onSeek: (frame: number) => void, onOffset: (frame: number) => void,
  onPlay: () => void, playing: boolean,
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<string>()
  const [invalid, setInvalid] = useState(false)
  const { narration, loading, error, muted, toggleMute, clear, open } = track
  function commit(value: string) {
    const next = parseTimecode(value)
    if (next === undefined || next >= frames) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setDraft(undefined)
    if (next !== start) onOffset(next)
  }
  return <section className="timeline narration card" aria-label="Voiceover preview">
    <fieldset disabled={busy}>
      <div className="timeline-heading">
        <h2><AudioLines size={17} /> Voiceover preview</h2>
        <button type="button" className="secondary-button" onClick={() => fileInput.current?.click()}>
          {narration ? 'Replace voiceover' : 'Import voiceover'}
        </button>
        <input type="file" accept="audio/*,.wav,.mp3,.m4a" hidden ref={fileInput} aria-label="Local voiceover file"
          onChange={event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) { onSeek(position); void open(file) }
          }} />
      </div>
      {loading && <p className="setting-description" role="status">Reading audio…</p>}
      {error && <p className="setting-description" role="alert">{error}</p>}
      {narration ? <>
        <div className="narration-waveform">
          <Waveform narration={narration} start={start} frames={frames} />
          <input type="range" aria-label="Voiceover playhead" aria-valuetext={timecode(position)}
            min={0} max={frames - 1} step={1} value={position} disabled={!ready}
            onChange={event => onSeek(Number(event.target.value))} />
        </div>
        <div className="narration-controls">
          <button type="button" className="secondary-button" disabled={!ready} onClick={onPlay}>{playing ? 'Pause preview' : 'Play preview'}</button>
          <button type="button" className="icon-button" aria-label={muted ? 'Unmute voiceover' : 'Mute voiceover'} onClick={toggleMute}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <label htmlFor="voiceover-start">Voiceover start</label>
          <input id="voiceover-start" value={draft ?? timecode(start)} aria-invalid={invalid}
            aria-describedby={invalid ? 'voiceover-offset-error' : undefined}
            onChange={event => { setDraft(event.target.value); setInvalid(false) }}
            onBlur={event => { if (draft !== undefined) commit(event.currentTarget.value) }}
            onKeyDown={event => {
              if (event.key === 'Enter') commit(event.currentTarget.value)
              if (event.key === 'Escape') { setDraft(undefined); setInvalid(false) }
            }} />
          <button type="button" className="icon-button" aria-label="Remove voiceover" onClick={() => { onSeek(position); clear() }}><Trash2 size={16} /></button>
        </div>
        {invalid && <small id="voiceover-offset-error" role="alert">Enter a time from 00:00:00 to {timecode(frames - 1)} (MM:SS:FF).</small>}
        <p className="setting-description narration-file" title={narration.name}>{narration.name}</p>
      </> : <p className="setting-description">Import an audio file to hear it alongside the map. The exported MP4 stays silent.</p>}
    </fieldset>
  </section>
}
