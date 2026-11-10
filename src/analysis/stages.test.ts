import { describe, expect, it } from 'vitest'
import { reached, stageBounds, stageOf, stageRange } from './stages'

describe('the stage split', () => {
  it('puts Book before the book plies, then After book, Middlegame and Endgame by the Divider', () => {
    const bounds = stageBounds(80, 8, { middle: 20, end: 60 })
    expect(bounds).toEqual({ book: 8, middlegame: 20, endgame: 60, plies: 80 })
    expect(stageRange(bounds, 'book')).toEqual([0, 8])
    expect(stageRange(bounds, 'afterBook')).toEqual([8, 20])
    expect(stageRange(bounds, 'middlegame')).toEqual([20, 60])
    expect(stageRange(bounds, 'endgame')).toEqual([60, 80])
    expect([0, 7, 8, 19, 20, 59, 60, 79].map((ply) => stageOf(bounds, ply))).toEqual([
      'book',
      'book',
      'afterBook',
      'afterBook',
      'middlegame',
      'middlegame',
      'endgame',
      'endgame',
    ])
  })

  it('with a book longer than the Divider’s middlegame, the middlegame starts after the book', () => {
    const bounds = stageBounds(80, 30, { middle: 20, end: 60 })
    expect(bounds).toEqual({ book: 30, middlegame: 30, endgame: 60, plies: 80 })
    expect(stageRange(bounds, 'afterBook')).toEqual([30, 30])
    expect(reached(bounds, 'afterBook')).toBe(true) // Book and After book always exist
    expect(stageOf(bounds, 30)).toBe('middlegame')
    // and past its endgame too
    expect(stageBounds(80, 70, { middle: 20, end: 60 })).toEqual({ book: 70, middlegame: 70, endgame: 70, plies: 80 })
  })

  it('with no middlegame, After book runs to the endgame (or the end)', () => {
    const bounds = stageBounds(80, 8, { middle: null, end: 50 })
    expect(bounds).toEqual({ book: 8, middlegame: 50, endgame: 50, plies: 80 })
    expect(reached(bounds, 'middlegame')).toBe(false)
    expect(reached(bounds, 'endgame')).toBe(true)
    const neither = stageBounds(40, 8, { middle: null, end: null })
    expect(neither).toEqual({ book: 8, middlegame: 40, endgame: 40, plies: 40 })
    expect(reached(neither, 'middlegame')).toBe(false)
    expect(reached(neither, 'endgame')).toBe(false)
  })

  it('with no endgame, the middlegame runs to the end', () => {
    const bounds = stageBounds(50, 8, { middle: 20, end: null })
    expect(bounds).toEqual({ book: 8, middlegame: 20, endgame: 50, plies: 50 })
    expect(reached(bounds, 'middlegame')).toBe(true)
    expect(reached(bounds, 'endgame')).toBe(false)
  })

  it('an empty Book and After book still exist; the book never runs past the game', () => {
    const bounds = stageBounds(10, 0, { middle: 0, end: null })
    expect(stageRange(bounds, 'book')).toEqual([0, 0])
    expect(reached(bounds, 'book')).toBe(true)
    expect(stageBounds(6, 9, { middle: null, end: null })).toEqual({ book: 6, middlegame: 6, endgame: 6, plies: 6 })
  })
})
