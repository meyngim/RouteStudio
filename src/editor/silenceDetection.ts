import { fps } from '../timeline'

export type PauseDetectOptions = {
  offsetFrames: number
  totalFrames: number
  existingCueFrames?: number[]
  maxNew?: number
  threshold?: number
  minSilenceSeconds?: number
  minGapSeconds?: number
}

/**
 * Finds silent pauses between spoken phrases in a voiceover waveform and returns
 * timeline frame numbers positioned where speech resumes after each pause.
 */
export function detectVoiceoverPauses(
  peaks: Float32Array,
  peaksPerSecond: number,
  {
    offsetFrames,
    totalFrames,
    existingCueFrames = [],
    maxNew = 24,
    threshold = 0.045,
    minSilenceSeconds = 0.35,
    minGapSeconds = 0.8,
  }: PauseDetectOptions,
): number[] {
  if (!peaks.length || peaksPerSecond <= 0 || totalFrames < 3 || maxNew <= 0) return []

  let firstVoiced = -1
  let lastVoiced = -1
  for (let i = 0; i < peaks.length; i += 1) {
    if (peaks[i] >= threshold) {
      if (firstVoiced === -1) firstVoiced = i
      lastVoiced = i
    }
  }
  if (firstVoiced === -1 || lastVoiced <= firstVoiced) return []

  const minSilentBins = Math.max(1, Math.round(minSilenceSeconds * peaksPerSecond))
  const minGapFrames = Math.max(1, Math.round(minGapSeconds * fps))
  const existingTolerance = 12

  const candidates: number[] = []
  let silentStart = -1
  for (let i = firstVoiced; i <= lastVoiced; i += 1) {
    if (peaks[i] < threshold) {
      if (silentStart === -1) silentStart = i
    } else {
      if (silentStart !== -1 && i - silentStart >= minSilentBins) {
        const frame = Math.round(offsetFrames + (i / peaksPerSecond) * fps)
        if (frame >= 1 && frame <= totalFrames - 2) candidates.push(frame)
      }
      silentStart = -1
    }
  }

  const result: number[] = []
  for (const frame of candidates) {
    if (result.length >= maxNew) break
    if (existingCueFrames.some(existing => Math.abs(existing - frame) <= existingTolerance)) continue
    if (result.some(accepted => Math.abs(accepted - frame) < minGapFrames)) continue
    result.push(frame)
  }
  return result
}
