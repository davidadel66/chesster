import { describe, expect, it } from 'vitest'
import { createPaceClock, remainingMs, remainingText } from './pace'

describe('remainingMs', () => {
  it('says nothing until three games have finished', () => {
    expect(remainingMs({ games: 0, ms: 0 }, 10)).toBeNull()
    expect(remainingMs({ games: 2, ms: 20_000 }, 10)).toBeNull()
  })

  it('projects the pace so far over the games left', () => {
    // 4 games in 40 s: 10 s a game, 30 games left → 300 s.
    expect(remainingMs({ games: 4, ms: 40_000 }, 30)).toBe(300_000)
    expect(remainingMs({ games: 4, ms: 40_000 }, 0)).toBe(0)
  })
})

describe('remainingText', () => {
  it('rounds to the minute, then to hours and minutes', () => {
    expect(remainingText(20_000)).toBe('under a minute left')
    expect(remainingText(70_000)).toBe('about 1 min left')
    expect(remainingText(6 * 60_000 + 20_000)).toBe('about 6 min left')
    expect(remainingText(59 * 60_000 + 40_000)).toBe('about 1 h left')
    expect(remainingText(80 * 60_000)).toBe('about 1 h 20 min left')
    expect(remainingText(2 * 3_600_000 + 4 * 60_000)).toBe('about 2 h 4 min left')
  })
})

describe('createPaceClock', () => {
  it('counts the time between resume and pause only, and the games finished', () => {
    let t = 1_000
    const pace = createPaceClock(() => t)
    pace.resume()
    t += 5_000
    pace.finished()
    expect(pace.now()).toEqual({ games: 1, ms: 5_000 })
    pace.pause()
    t += 60_000 // paused: the clock stands
    pace.resume()
    t += 3_000
    pace.finished()
    pace.pause()
    expect(pace.now()).toEqual({ games: 2, ms: 8_000 })
  })
})
