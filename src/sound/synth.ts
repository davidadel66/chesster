/**
 * The six sounds, synthesised (ADR 0016, decisions #7): no files, no licence, no download. Each is rendered once
 * per sample rate into plain samples (pure, so Vitest can hear it in numbers); the player copies them into
 * AudioBuffers. Recorded files can replace any of them under the same name.
 *
 * - move: a light knock (a 4 ms band-passed noise burst, a ~150 Hz body and two short wooden modes)
 * - capture: a heavier, lower knock, and a softer second one (the piece taken)
 * - check: the knock with a faint high tick after it
 * - wrong: a soft low thud, its pitch falling (never a buzzer)
 * - done: two soft sine notes, rising a fourth
 * - end: one low bell
 */
export const SOUND_NAMES = ['move', 'capture', 'check', 'wrong', 'done', 'end'] as const

/** One of the six sounds (ADR 0016): the seam a recorded file would replace. */
export type SoundName = (typeof SOUND_NAMES)[number]

/** The level every sound is brought to, as `loudness` measures it. */
const TARGET = 0.11
/** The loudness window, and the frequency below which a laptop or phone speaker plays little. */
const WINDOW_S = 0.05
const HEARD_FROM_HZ = 200
/** Every sound ends on a short fade, so it never clicks off. */
const FADE_S = 0.01

interface Biquad {
  b0: number
  b1: number
  b2: number
  a1: number
  a2: number
}

/** RBJ cookbook filters (normalised by a0). */
function bandpass(rate: number, hz: number, q: number): Biquad {
  const w = (2 * Math.PI * hz) / rate
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  return { b0: alpha / a0, b1: 0, b2: -alpha / a0, a1: (-2 * Math.cos(w)) / a0, a2: (1 - alpha) / a0 }
}

function highpass(rate: number, hz: number, q = Math.SQRT1_2): Biquad {
  const w = (2 * Math.PI * hz) / rate
  const alpha = Math.sin(w) / (2 * q)
  const cos = Math.cos(w)
  const a0 = 1 + alpha
  return { b0: (1 + cos) / 2 / a0, b1: -(1 + cos) / a0, b2: (1 + cos) / 2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 }
}

function filtered(input: Float32Array, { b0, b1, b2, a1, a2 }: Biquad): Float32Array {
  const out = new Float32Array(input.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < input.length; i++) {
    const x = input[i]
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
    out[i] = y
    x2 = x1
    x1 = x
    y2 = y1
    y1 = y
  }
  return out
}

/** A seeded uniform noise in [-1, 1) (mulberry32), so a sound is the same every time. */
function noise(length: number, seed: number): Float32Array {
  let a = seed >>> 0
  return Float32Array.from({ length }, () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1
  })
}

/** A linear attack, then an exponential decay with time constant `tau` (seconds). */
const envelope = (t: number, attack: number, tau: number) => (t < attack ? t / attack : Math.exp(-(t - attack) / tau))

interface Tone {
  at: number // seconds from the sound's start
  hz: number
  toHz?: number // a glide to this pitch over the tone's decay
  amp: number
  attack: number
  tau: number
}

function addTone(out: Float32Array, rate: number, { at, hz, toHz = hz, amp, attack, tau }: Tone): void {
  let phase = 0
  for (let i = Math.round(at * rate); i < out.length; i++) {
    const t = i / rate - at
    const f = toHz + (hz - toHz) * Math.exp(-t / tau)
    phase += (2 * Math.PI * f) / rate
    out[i] += amp * envelope(t, attack, tau) * Math.sin(phase)
  }
}

interface Burst {
  at: number
  amp: number
  hz: number // the band's centre
  q: number
  tau: number // a few ms: the burst is 3–5 ms long
  seed: number
}

function addBurst(out: Float32Array, rate: number, { at, amp, hz, q, tau, seed }: Burst): void {
  const start = Math.round(at * rate)
  const raw = noise(out.length - start, seed).map((x, i) => x * envelope(i / rate, 0.0003, tau))
  const band = filtered(raw, bandpass(rate, hz, q))
  for (let i = 0; i < band.length; i++) out[start + i] += amp * band[i]
}

/** A wooden knock at `at`: the click, the low body and the wood's two short modes. */
function addKnock(out: Float32Array, rate: number, at: number, heavy: boolean, amp = 1): void {
  addBurst(out, rate, { at, amp: amp * 2.4, hz: heavy ? 1700 : 2600, q: 1.1, tau: heavy ? 0.0016 : 0.0011, seed: heavy ? 7 : 3 })
  addTone(out, rate, { at, hz: heavy ? 125 : 150, amp: amp * 0.55, attack: 0.0008, tau: heavy ? 0.04 : 0.026 })
  addTone(out, rate, { at, hz: heavy ? 560 : 720, amp: amp * 0.35, attack: 0.0005, tau: heavy ? 0.017 : 0.012 })
  addTone(out, rate, { at, hz: heavy ? 1010 : 1240, amp: amp * 0.15, attack: 0.0005, tau: 0.006 })
}

/** A soft note: a sine with a touch of its octave. */
function addNote(out: Float32Array, rate: number, at: number, hz: number, amp: number): void {
  addTone(out, rate, { at, hz, amp, attack: 0.006, tau: 0.17 })
  addTone(out, rate, { at, hz: hz * 2, amp: amp * 0.12, attack: 0.006, tau: 0.09 })
}

/** A bell's partials (ratio to the strike, amplitude, decay), low and soft. */
const BELL: [number, number, number][] = [
  [0.5, 0.5, 0.6],
  [1, 1, 0.45],
  [1.2, 0.45, 0.35],
  [1.5, 0.3, 0.25],
  [2, 0.25, 0.18],
  [2.67, 0.12, 0.1],
]

const LENGTH_S: Record<SoundName, number> = { move: 0.11, capture: 0.17, check: 0.19, wrong: 0.26, done: 0.66, end: 0.8 }

function raw(name: SoundName, rate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.round(LENGTH_S[name] * rate))
  switch (name) {
    case 'move':
      addKnock(out, rate, 0, false)
      break
    case 'capture':
      addKnock(out, rate, 0, true)
      addKnock(out, rate, 0.045, false, 0.5)
      break
    case 'check':
      addKnock(out, rate, 0, false)
      addTone(out, rate, { at: 0.035, hz: 2093, amp: 0.16, attack: 0.002, tau: 0.03 })
      break
    case 'wrong':
      addTone(out, rate, { at: 0, hz: 150, toHz: 95, amp: 1, attack: 0.006, tau: 0.06 })
      addTone(out, rate, { at: 0, hz: 300, toHz: 190, amp: 0.35, attack: 0.006, tau: 0.04 })
      addBurst(out, rate, { at: 0, amp: 0.6, hz: 320, q: 0.8, tau: 0.004, seed: 11 })
      break
    case 'done':
      addNote(out, rate, 0, 659.25, 0.8) // E5
      addNote(out, rate, 0.12, 880, 1) // A5
      break
    case 'end':
      for (const [ratio, amp, tau] of BELL) addTone(out, rate, { at: 0, hz: 392 * ratio, amp, attack: 0.003, tau })
      break
  }
  return out
}

/** The RMS of the loudest 50 ms, heard through a 200 Hz high-pass (what a small speaker plays). */
export function loudness(samples: Float32Array, rate: number): number {
  const heard = filtered(samples, highpass(rate, HEARD_FROM_HZ))
  const window = Math.min(heard.length, Math.round(WINDOW_S * rate))
  let sum = 0
  for (let i = 0; i < window; i++) sum += heard[i] ** 2
  let most = sum
  for (let i = window; i < heard.length; i++) {
    sum += heard[i] ** 2 - heard[i - window] ** 2
    most = Math.max(most, sum)
  }
  return window === 0 ? 0 : Math.sqrt(Math.max(0, most) / window)
}

/** The sound `name` at `rate`: brought to the common loudness, faded out at its end. */
export function renderSound(name: SoundName, rate: number): Float32Array<ArrayBuffer> {
  const out = raw(name, rate)
  const scale = TARGET / loudness(out, rate)
  const fade = Math.round(FADE_S * rate)
  for (let i = 0; i < out.length; i++) {
    const left = out.length - 1 - i
    out[i] *= left < fade ? 0.5 - 0.5 * Math.cos((Math.PI * left) / fade) : 1
    out[i] *= scale
  }
  return out
}
