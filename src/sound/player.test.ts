import { afterEach, describe, expect, it } from 'vitest'
import { setSoundOn, soundOn } from './mute'
import { needsRebuild, shouldPlay } from './player'

// ui-ux ticket 13 (ADR 0016): sound is on until turned off, and a play is dropped, never queued.

describe('the mute flag', () => {
  afterEach(() => setSoundOn(true))

  it('is on by default', () => {
    expect(soundOn()).toBe(true)
  })

  it('turns off and on again', () => {
    setSoundOn(false)
    expect(soundOn()).toBe(false)
    setSoundOn(true)
    expect(soundOn()).toBe(true)
  })
})

describe('shouldPlay', () => {
  const ok = { state: 'running', hidden: false, muted: false, lastAt: undefined, now: 1000 } as const

  it('plays on a running context in a visible tab, unmuted', () => {
    expect(shouldPlay(ok)).toBe(true)
  })

  it('drops a play while the context is not running: none yet (before the first touch), suspended, interrupted or closed', () => {
    for (const state of [null, 'suspended', 'interrupted', 'closed'] as const) expect(shouldPlay({ ...ok, state }), String(state)).toBe(false)
  })

  it('drops a play in a hidden tab, or while muted', () => {
    expect(shouldPlay({ ...ok, hidden: true })).toBe(false)
    expect(shouldPlay({ ...ok, muted: true })).toBe(false)
  })

  it('drops the same sound within 60 ms of the last, either side (plays are scheduled ahead)', () => {
    expect(shouldPlay({ ...ok, lastAt: 941 })).toBe(false)
    expect(shouldPlay({ ...ok, lastAt: 1059 })).toBe(false)
    expect(shouldPlay({ ...ok, lastAt: 940 })).toBe(true)
    expect(shouldPlay({ ...ok, lastAt: 1060 })).toBe(true)
  })
})

describe('needsRebuild', () => {
  it('a context neither running nor suspended (iOS reports "interrupted") is made again', () => {
    expect(needsRebuild('running')).toBe(false)
    expect(needsRebuild('suspended')).toBe(false)
    expect(needsRebuild('interrupted')).toBe(true)
    expect(needsRebuild('closed')).toBe(true)
  })
})
