import { describe, expect, it } from 'vitest'
import { cleanReview, ladder, press } from './hint'

describe('ladder', () => {
  it('shows the idea by itself on a New move with a cue; next is the move, and a first-try move is clean', () => {
    const at = ladder({ cue: true, isNew: true }, 0)
    expect(at.shown).toEqual(['idea'])
    expect(at.next).toBe('move')
    expect(cleanReview({ isNew: true }, { notAlsoGood: false, alsoGood: false }, 0)).toBe(true)
  })

  it('one press on a New move with a cue shows the move: the idea was already showing, and nothing is left', () => {
    const asked = press(ladder({ cue: true, isNew: true }, 0))
    expect(ladder({ cue: true, isNew: true }, asked)).toEqual({ shown: ['idea', 'move'], next: null })
    expect(cleanReview({ isNew: true }, { notAlsoGood: false, alsoGood: false }, asked)).toBe(false)
  })

  it('shows nothing on a Learning or Known move with a cue; next is the idea, and pressing is not clean', () => {
    const at = ladder({ cue: true, isNew: false }, 0)
    expect(at.shown).toEqual([])
    expect(at.next).toBe('idea')
    expect(ladder({ cue: true, isNew: false }, 1)).toEqual({ shown: ['idea'], next: 'piece' })
    expect(cleanReview({ isNew: false }, { notAlsoGood: false, alsoGood: false }, 1)).toBe(false)
  })

  it('has only the move on a New move without a cue: one press shows it', () => {
    const at = ladder({ cue: false, isNew: true }, 0)
    expect(at).toEqual({ shown: [], next: 'move' })
    expect(ladder({ cue: false, isNew: true }, press(at))).toEqual({ shown: ['move'], next: null })
  })

  it('one wrong attempt on a New move shows the move, with a cue or without; it is a slip, and nothing is left to ask', () => {
    expect(ladder({ cue: true, isNew: true, wrongAttempts: 1 }, 0)).toEqual({ shown: ['idea', 'move'], next: null })
    expect(ladder({ cue: false, isNew: true, wrongAttempts: 1 }, 0)).toEqual({ shown: ['move'], next: null })
    expect(cleanReview({ isNew: true }, { notAlsoGood: true, alsoGood: false }, 0)).toBe(false)
  })

  it('starts at the piece on a Learning or Known move without a cue', () => {
    expect(ladder({ cue: false, isNew: false }, 0)).toEqual({ shown: [], next: 'piece' })
    expect(ladder({ cue: false, isNew: false }, 1)).toEqual({ shown: ['piece'], next: 'move' })
  })

  it('a first wrong attempt after asking for the idea shows nothing more on a Learning move', () => {
    const asked = press(ladder({ cue: true, isNew: false }, 0)) // "Hint idea"
    expect(ladder({ cue: true, isNew: false, wrongAttempts: 1 }, asked)).toEqual({ shown: ['idea'], next: 'piece' })
    // …and a press after a wrong attempt gives the piece, not the idea again.
    expect(press(ladder({ cue: true, isNew: false, wrongAttempts: 1 }, 0))).toBe(2)
  })

  it('climbs a rung by itself with each wrong attempt on a Learning or Known move: the idea, then the piece, then the move', () => {
    const learning = { cue: true, isNew: false }
    expect(ladder({ ...learning, wrongAttempts: 1 }, 0)).toEqual({ shown: ['idea'], next: 'piece' })
    expect(ladder({ ...learning, wrongAttempts: 2 }, 0)).toEqual({ shown: ['idea', 'piece'], next: 'move' })
    expect(ladder({ ...learning, wrongAttempts: 3 }, 0)).toEqual({ shown: ['idea', 'piece', 'move'], next: null })
    expect(ladder({ ...learning, wrongAttempts: 7 }, 0)).toEqual({ shown: ['idea', 'piece', 'move'], next: null })
  })

  it('combines presses and wrong attempts by the max', () => {
    const learning = { cue: true, isNew: false }
    expect(ladder({ ...learning, wrongAttempts: 1 }, 2)).toEqual({ shown: ['idea', 'piece'], next: 'move' })
    expect(ladder({ ...learning, wrongAttempts: 2 }, 1)).toEqual({ shown: ['idea', 'piece'], next: 'move' })
    expect(ladder({ ...learning, wrongAttempts: 2 }, 3)).toEqual({ shown: ['idea', 'piece', 'move'], next: null })
    // A press after two wrong attempts asks for the move.
    expect(press(ladder({ ...learning, wrongAttempts: 2 }, 0))).toBe(3)
  })

  it('without a cue, the second wrong attempt shows the piece and the third the move, as with one', () => {
    const learning = { cue: false, isNew: false }
    expect(ladder({ ...learning, wrongAttempts: 1 }, 0)).toEqual({ shown: [], next: 'piece' })
    expect(ladder({ ...learning, wrongAttempts: 2 }, 0)).toEqual({ shown: ['piece'], next: 'move' })
    expect(ladder({ ...learning, wrongAttempts: 3 }, 0)).toEqual({ shown: ['piece', 'move'], next: null })
  })

  it('has no next after the last rung, however often it is pressed', () => {
    expect(ladder({ cue: false, isNew: false }, 2)).toEqual({ shown: ['piece', 'move'], next: null })
    expect(ladder({ cue: true, isNew: true }, 3)).toEqual({ shown: ['idea', 'move'], next: null })
    expect(press(ladder({ cue: true, isNew: true }, 3))).toBe(2)
    expect(ladder({ cue: true, isNew: false }, 3).next).toBeNull()
    expect(ladder({ cue: true, isNew: false }, 9)).toEqual({ shown: ['idea', 'piece', 'move'], next: null })
  })
})

describe('cleanReview', () => {
  const NONE = { notAlsoGood: false, alsoGood: false }
  const NEW = { isNew: true }
  const LEARNING = { isNew: false }

  it('is clean only with no wrong attempt that was not also good and no press', () => {
    expect(cleanReview(NEW, NONE, 0)).toBe(true)
    expect(cleanReview(LEARNING, NONE, 0)).toBe(true)
    expect(cleanReview(NEW, { notAlsoGood: true, alsoGood: false }, 0)).toBe(false)
    expect(cleanReview(LEARNING, { notAlsoGood: true, alsoGood: false }, 0)).toBe(false)
    expect(cleanReview(NEW, NONE, 1)).toBe(false)
    expect(cleanReview(LEARNING, NONE, 2)).toBe(false)
  })

  it('an also-good attempt on a New move is clean: it was a guess from the cue (easier-learning 05)', () => {
    expect(cleanReview(NEW, { notAlsoGood: false, alsoGood: true }, 0)).toBe(true)
  })

  it('an also-good attempt on a Learning or Known move is a slip: the repertoire move was not recalled', () => {
    expect(cleanReview(LEARNING, { notAlsoGood: false, alsoGood: true }, 0)).toBe(false)
  })

  it('an also-good attempt does not undo one that was not also good, or a press', () => {
    expect(cleanReview(NEW, { notAlsoGood: true, alsoGood: true }, 0)).toBe(false)
    expect(cleanReview(NEW, { notAlsoGood: false, alsoGood: true }, 1)).toBe(false)
  })
})
