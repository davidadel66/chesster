import { describe, expect, it } from 'vitest'
import { heardMove } from './heard'

// ui-ux 3.6: the hidden live region names the opponent's last move before "Your move" ("Black played 2…Nc6.").

describe('heardMove', () => {
  it("names the opponent's last move with its number and the side in full", () => {
    expect(heardMove(['e4', 'e5'], 'white')).toBe('Black played 1…e5.')
    expect(heardMove(['e4', 'e5', 'Nf3', 'Nc6'], 'white')).toBe('Black played 2…Nc6.')
    expect(heardMove(['e4', 'c5', 'Nf3'], 'black')).toBe('White played 2.Nf3.')
    expect(heardMove(['e4'], 'black')).toBe('White played 1.e4.')
  })

  it('says nothing before any move, or when the last move was yours', () => {
    expect(heardMove([], 'white')).toBe('')
    expect(heardMove([], 'black')).toBe('')
    expect(heardMove(['e4'], 'white')).toBe('')
    expect(heardMove(['e4', 'c5'], 'black')).toBe('')
  })
})
