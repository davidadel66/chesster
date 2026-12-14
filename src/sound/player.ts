import type { SoundName } from './moveSound'
import { soundOn } from './mute'
import { SOUND_NAMES, renderSound } from './synth'

/**
 * Board sound's playback (ADR 0016): plain Web Audio, one context made on the first touch or key, the six sounds
 * built into buffers then, a fresh source per play. A play is dropped, never queued. `navigator.audioSession` is
 * left unset, so an iPhone's silent switch still mutes the app and the learner's music keeps playing.
 */

/** A play's context, as the drop rules read it: no context yet is `null`. */
export interface PlayCheck {
  state: AudioContextState | 'interrupted' | null
  hidden: boolean
  muted: boolean
  /** When this sound last played (or is scheduled to), in ms; none yet: undefined. */
  lastAt: number | undefined
  /** When this play would start, in ms on the same clock. */
  now: number
}

/** The same sound twice within this is one (a key held down, a double render). */
export const REPEAT_MS = 60

/** A play is dropped, never queued: no running context, a hidden tab, muted, or the same sound within 60 ms. */
export function shouldPlay({ state, hidden, muted, lastAt, now }: PlayCheck): boolean {
  if (state !== 'running' || hidden || muted) return false
  return lastAt === undefined || Math.abs(now - lastAt) >= REPEAT_MS
}

/** A context neither running nor suspended (closed, or iOS's 'interrupted') is made again. */
export const needsRebuild = (state: PlayCheck['state']): boolean => state !== 'running' && state !== 'suspended'

/** Every play's level before its own gain: the sounds sit under whatever else the learner hears. */
export const MASTER_GAIN = 0.6
/** `resume()` sometimes never settles: the primer stops waiting after this. */
const RESUME_TIMEOUT_MS = 400
const PRIMER_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown'] as const

/** What a play that starts tells the window (`chesster:sound`): the e2e seam, harmless in production. */
export interface SoundEventDetail {
  name: SoundName
  gain: number
  delayMs: number
}

let context: AudioContext | null = null
let buffers = new Map<SoundName, AudioBuffer>()
const lastAt = new Map<SoundName, number>()
let armed = false

function makeContext(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  try {
    return new AudioContext({ latencyHint: 'interactive' })
  } catch {
    return null
  }
}

/** The six sounds at the context's own rate, so nothing is resampled. */
function build(ctx: AudioContext): void {
  buffers = new Map(
    SOUND_NAMES.map((name) => {
      const samples = renderSound(name, ctx.sampleRate)
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
      buffer.copyToChannel(samples, 0)
      return [name, buffer]
    }),
  )
}

function disarm(): void {
  armed = false
  for (const type of PRIMER_EVENTS) window.removeEventListener(type, primer, { capture: true })
}

/** A touch or a key: the context is made (or made again), resumed, and the six sounds built; then the primer goes. */
function primer(): void {
  if (context === null || needsRebuild(context.state)) {
    if (context !== null && context.state !== 'closed') context.close().catch(() => {})
    context = makeContext()
    if (context === null) return disarm() // no Web Audio here: nothing will ever play
    build(context)
  }
  const ctx = context
  void Promise.race([ctx.resume().catch(() => {}), new Promise((resolve) => setTimeout(resolve, RESUME_TIMEOUT_MS))]).then(() => {
    if (ctx.state === 'running') disarm()
  })
}

/**
 * Waits for the first touch or key (capture phase on the window), as browsers start audio only after one. Called
 * by the boards that sound; nothing is made before a touch, so a page loaded straight into Practice is silent until
 * then, with no autoplay warning.
 */
export function armSound(): void {
  if (armed) return
  armed = true
  for (const type of PRIMER_EVENTS) window.addEventListener(type, primer, { capture: true, passive: true })
}

/** Plays `name` at `gain` (of the master), `delayMs` from now, unless the drop rules say no. */
export function play(name: SoundName, { gain = 1, delayMs = 0 }: { gain?: number; delayMs?: number } = {}): void {
  // Suspended by the browser, or interrupted (iOS): the next touch resumes or remakes it.
  if (context !== null && context.state !== 'running') armSound()
  const at = performance.now() + delayMs
  const check: PlayCheck = { state: context?.state ?? null, hidden: document.visibilityState === 'hidden', muted: !soundOn(), lastAt: lastAt.get(name), now: at }
  const buffer = buffers.get(name)
  if (context === null || buffer === undefined || !shouldPlay(check)) return
  lastAt.set(name, at)
  const source = context.createBufferSource()
  source.buffer = buffer
  const level = context.createGain()
  level.gain.value = MASTER_GAIN * gain
  source.connect(level).connect(context.destination)
  source.onended = () => {
    source.disconnect()
    level.disconnect()
  }
  source.start(context.currentTime + delayMs / 1000)
  window.dispatchEvent(new CustomEvent<SoundEventDetail>('chesster:sound', { detail: { name, gain, delayMs } }))
}
