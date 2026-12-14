import { describe, expect, it } from 'vitest'
import { SOUND_NAMES, loudness, renderSound } from './synth'

// ui-ux ticket 13 (ADR 0016, decisions #7): the six sounds are synthesised, no files. Each starts at once, ends in
// silence, never clips, keeps to its length, and all six are equally loud.

const RATES = [44_100, 48_000]
const KNOCKS = ['move', 'capture', 'check'] as const
const seconds = (samples: Float32Array, rate: number) => samples.length / rate
const peak = (samples: Float32Array) => samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
const sine = (hz: number, amp: number, rate: number) => Float32Array.from({ length: rate / 2 }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate))

describe('loudness', () => {
  it('is the RMS of the loudest 50 ms: a 1 kHz sine of amplitude 0.5 reads 0.5/√2', () => {
    expect(loudness(sine(1000, 0.5, 48_000), 48_000)).toBeCloseTo(0.5 / Math.SQRT2, 2)
  })

  it('hears little below 200 Hz, as a laptop or phone speaker plays little there: a 50 Hz sine reads under a tenth of its RMS', () => {
    expect(loudness(sine(50, 0.5, 48_000), 48_000)).toBeLessThan(0.1 * (0.5 / Math.SQRT2))
  })

  it('is 0 for silence', () => {
    expect(loudness(new Float32Array(4800), 48_000)).toBe(0)
  })
})

describe('renderSound', () => {
  it('has the six sounds', () => {
    expect([...SOUND_NAMES].sort()).toEqual(['capture', 'check', 'done', 'end', 'move', 'wrong'])
  })

  for (const rate of RATES) {
    for (const name of SOUND_NAMES) {
      it(`${name} at ${rate} Hz starts at once, ends in silence and never clips`, () => {
        const samples = renderSound(name, rate)
        const top = peak(samples)
        expect(top, 'never clips').toBeLessThanOrEqual(0.99)
        expect(top, 'is heard').toBeGreaterThan(0.05)
        expect(peak(samples.subarray(0, Math.round(rate * 0.012))), 'no silence at the start').toBeGreaterThan(0.25 * top)
        expect(Math.abs(samples[samples.length - 1]), 'no click at the end').toBeLessThan(1e-3)
      })
    }

    it(`at ${rate} Hz a knock lasts under 200 ms, a cue under 800 ms`, () => {
      for (const name of SOUND_NAMES) {
        const cap = (KNOCKS as readonly string[]).includes(name) ? 0.2 : 0.8
        expect(seconds(renderSound(name, rate), rate), name).toBeLessThanOrEqual(cap)
      }
    })

    it(`at ${rate} Hz all six are equally loud (within 1 dB)`, () => {
      const levels = SOUND_NAMES.map((name) => loudness(renderSound(name, rate), rate))
      const db = (x: number) => 20 * Math.log10(x)
      expect(db(Math.max(...levels)) - db(Math.min(...levels))).toBeLessThanOrEqual(1)
    })
  }

  it('renders the same samples every time (the noise is seeded)', () => {
    expect(renderSound('capture', 48_000)).toEqual(renderSound('capture', 48_000))
  })

  it('the three knocks differ: a capture lasts longer than a move, a check is not a move', () => {
    const rate = 48_000
    const move = renderSound('move', rate)
    expect(renderSound('capture', rate).length).toBeGreaterThan(move.length)
    expect(renderSound('check', rate)).not.toEqual(move)
  })
})
