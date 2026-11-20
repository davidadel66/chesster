import { describe, expect, it } from 'vitest'
import { cleanReview, ladder } from './hint'

describe('ladder', () => {
  it('shows the idea by itself on a New move with a cue; next is the piece, and a first-try move is clean', () => {
    const at = ladder({ cue: true, isNew: true }, 0)
    expect(at.shown).toEqual(['idea'])
    expect(at.next).toBe('piece')
    expect(cleanReview(false, 0)).toBe(true)
  })

  it('shows nothing on a Learning or Known move with a cue; next is the idea, and pressing is not clean', () => {
    const at = ladder({ cue: true, isNew: false }, 0)
    expect(at.shown).toEqual([])
    expect(at.next).toBe('idea')
    expect(ladder({ cue: true, isNew: false }, 1)).toEqual({ shown: ['idea'], next: 'piece' })
    expect(cleanReview(false, 1)).toBe(false)
  })

  it('starts at the piece without a cue, New or not', () => {
    expect(ladder({ cue: false, isNew: true }, 0)).toEqual({ shown: [], next: 'piece' })
    expect(ladder({ cue: false, isNew: false }, 0)).toEqual({ shown: [], next: 'piece' })
    expect(ladder({ cue: false, isNew: false }, 1)).toEqual({ shown: ['piece'], next: 'move' })
  })

  it('has no next after the last rung, however often it is pressed', () => {
    expect(ladder({ cue: false, isNew: false }, 2)).toEqual({ shown: ['piece', 'move'], next: null })
    expect(ladder({ cue: true, isNew: true }, 2)).toEqual({ shown: ['idea', 'piece', 'move'], next: null })
    expect(ladder({ cue: true, isNew: false }, 3).next).toBeNull()
    expect(ladder({ cue: true, isNew: false }, 9)).toEqual({ shown: ['idea', 'piece', 'move'], next: null })
  })
})

describe('cleanReview', () => {
  it('is clean only with no wrong attempt and no press', () => {
    expect(cleanReview(false, 0)).toBe(true)
    expect(cleanReview(true, 0)).toBe(false)
    expect(cleanReview(false, 2)).toBe(false)
  })
})
