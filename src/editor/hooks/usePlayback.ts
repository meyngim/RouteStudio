import { useEffect, useState, type RefObject } from 'react'
import { fps, type Project } from '../../project'
import type { Flight } from '../../map/flight'
import type { ImageAssets } from '../../map/images'
import type { Coordinate } from '../../map/geography'
import { scheduleNarration, type useNarration } from '../Narration'

type Voiceover = ReturnType<typeof useNarration>

/**
 * Playhead, transport, and the render loop. Uses the same `draw(frame)` evaluator as export.
 * While playing, the voiceover clock drives the playhead so map and audio stay in sync.
 */
export function usePlayback({ map, time, ready, busy, project, assets, voiceover, voiceoverStart, firstFrame, playbackEnd, lastFrame,
  focusLeg, overviewWaypoints, onRenderError, onAudioError }: {
  map: RefObject<Flight | null>, time: RefObject<number>, ready: boolean, busy: boolean,
  project: Project, assets: ImageAssets, voiceover: Voiceover, voiceoverStart: number,
  /** First frame of the playable range (a camera preset preview may start later). */
  firstFrame: number, playbackEnd: number, lastFrame: number,
  focusLeg?: number, overviewWaypoints?: Coordinate[],
  onRenderError: (message: string) => void, onAudioError: (message: string) => void,
}) {
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const { audio, narration } = voiceover

  useEffect(() => { if (!ready) setPlaying(false) }, [ready])

  // Keep the playhead inside the clip when the clip gets shorter (undo, timing edits, format changes).
  useEffect(() => {
    if (position > lastFrame) {
      time.current = lastFrame
      setPosition(lastFrame)
    }
  }, [position, lastFrame, time])

  useEffect(() => {
    const current = map.current
    if (!ready || busy || !playing || !current) return
    let request: number
    const from = time.current
    const start = performance.now()
    const device = narration ? audio.current : null
    const scheduled = device && narration
      ? scheduleNarration(device.context, device.gain, narration.buffer, from / fps, voiceoverStart / fps, playbackEnd / fps)
      : null

    function tick(now: number) {
      const elapsed = device && scheduled ? device.context.currentTime - scheduled.origin : (now - start) / 1000
      const next = Math.min(playbackEnd - 1, from + Math.max(0, Math.floor(elapsed * fps)))
      if (elapsed >= (playbackEnd - from) / fps) {
        if (time.current !== next) {
          time.current = next
          setPosition(next)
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
        current!.draw(next, project, assets)
      } catch {
        onRenderError('The map could not render this route.')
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
    // onRenderError is stable enough for this loop; re-running on its identity would restart playback.
  }, [project, ready, busy, playing, audio, narration, voiceoverStart, playbackEnd, assets, map, time]) // eslint-disable-line

  useEffect(() => {
    const current = map.current
    if (!ready || busy || playing || !current) return
    const deadline = performance.now() + 15000
    let request: number
    function renderStill() {
      try {
        current!.draw(position, project, assets, focusLeg, overviewWaypoints)
        if (!current!.isSettled() && performance.now() < deadline) request = requestAnimationFrame(renderStill)
      } catch {
        onRenderError('The map could not render this view.')
      }
    }
    renderStill()
    return () => cancelAnimationFrame(request)
  }, [project, ready, busy, playing, position, assets, focusLeg, overviewWaypoints, map]) // eslint-disable-line

  /** Move the playhead without playing. Clamped to the clip. */
  function seek(next: number, maxFrame = lastFrame) {
    setPlaying(false)
    const frame = Math.max(0, Math.min(next, maxFrame))
    time.current = frame
    setPosition(frame)
  }

  function play() {
    const context = narration && audio.current?.context
    if (context) void context.resume().catch(() => {
      setPlaying(false)
      onAudioError('Couldn’t start audio playback. Try playing again.')
    })
    setPlaying(true)
  }

  function toggle() {
    if (playing) {
      setPlaying(false)
      return
    }
    if (time.current >= playbackEnd - 1 || time.current < firstFrame) seek(firstFrame)
    play()
  }

  return { position, playing, seek, play, toggle, pause: () => setPlaying(false) }
}
