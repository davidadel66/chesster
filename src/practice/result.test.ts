import { describe, expect, it } from 'vitest'
import { lineResult, sessionResult } from './result'

describe('lineResult: a line’s result in the foot (ADR 0015)', () => {
  it('reads "n of n clean" in the success tone when every move played by hand was clean', () => {
    expect(lineResult(4, 4)).toEqual({ text: '4 of 4 clean', tone: 'success' })
  })

  it('reads a line with a slip in the neutral tone, not as an alarm', () => {
    expect(lineResult(7, 8)).toEqual({ text: '7 of 8 clean', tone: 'neutral' })
    expect(lineResult(1, 2)).toEqual({ text: '1 of 2 clean', tone: 'neutral' })
  })

  it('reads a line with no clean move in the danger tone', () => {
    expect(lineResult(0, 3)).toEqual({ text: '0 of 3 clean', tone: 'danger' })
  })

  it('reads "Line complete" with no count, neutral, when every move played itself (never "0 of 0")', () => {
    expect(lineResult(0, 0)).toEqual({ text: 'Line complete', tone: 'neutral' })
  })
})

describe('sessionResult: the plan’s end in the foot, its lines counted by the same rule', () => {
  it('counts lines: all clean → success, some → neutral, none → danger', () => {
    expect(sessionResult({ clean: 4, lines: 4 }, null)).toEqual({ text: 'Session done · 4 of 4 clean', tone: 'success' })
    expect(sessionResult({ clean: 3, lines: 4 }, null)).toEqual({ text: 'Session done · 3 of 4 clean', tone: 'neutral' })
    expect(sessionResult({ clean: 0, lines: 2 }, null)).toEqual({ text: 'Session done · 0 of 2 clean', tone: 'danger' })
  })

  it('reads "Session done", neutral, with no line counted', () => {
    expect(sessionResult({ clean: 0, lines: 0 }, null)).toEqual({ text: 'Session done', tone: 'neutral' })
  })

  it('is followed by the stop’s line when there is one', () => {
    expect(sessionResult({ clean: 3, lines: 4 }, 'All caught up in Two Knights Defense')).toEqual({
      text: 'Session done · 3 of 4 clean · All caught up in Two Knights Defense',
      tone: 'neutral',
    })
    expect(sessionResult({ clean: 0, lines: 0 }, 'All caught up').text).toBe('Session done · All caught up')
  })
})
