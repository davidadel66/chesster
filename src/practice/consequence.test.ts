import { describe, expect, it } from 'vitest'
import { consequence } from './consequence'

describe('consequence', () => {
  it('is null when either eval is missing', () => {
    expect(consequence(undefined, { cp: 0 }, 'white', 'd3', 'Ng5')).toBeNull()
    expect(consequence({ cp: 0 }, undefined, 'white', 'd3', 'Ng5')).toBeNull()
  })

  it('costs about a pawn from 1.0 up, in pawns beyond that (capped at 9)', () => {
    expect(consequence({ cp: 20 }, { cp: -80 }, 'white', 'd3', 'Ng5')).toEqual({ kind: 'pawns', text: 'Ng5 costs about a pawn.' })
    expect(consequence({ cp: 20 }, { cp: -130 }, 'white', 'd3', 'Ng5')?.text).toBe('Ng5 costs about a pawn.')
    expect(consequence({ cp: 20 }, { cp: -230 }, 'white', 'd3', 'Ng5')?.text).toBe('Ng5 costs about 2 pawns.')
    expect(consequence({ cp: 0 }, { cp: -5000 }, 'white', 'd3', 'Ng5')?.text).toBe('Ng5 costs about 9 pawns.')
  })

  it('gives up some of your edge between 0.3 and 1.0', () => {
    expect(consequence({ cp: 20 }, { cp: -10 }, 'white', 'd3', 'Ng5')).toEqual({ kind: 'edge', text: 'Ng5 gives up some of your edge.' })
    expect(consequence({ cp: 20 }, { cp: -79 }, 'white', 'd3', 'Ng5')?.kind).toBe('edge')
  })

  it('is also playable under 0.3, naming the taught move', () => {
    expect(consequence({ cp: 24 }, { cp: 11 }, 'white', 'd3', 'Ng5')).toEqual({
      kind: 'playable',
      text: 'Ng5 is also playable, but the tree teaches d3 because it’s what works at your level.',
    })
    // Better than the taught move is also playable.
    expect(consequence({ cp: 10 }, { cp: 40 }, 'white', 'd3', 'Ng5')?.kind).toBe('playable')
  })

  it('reads the evals from your side: the same numbers flip for Black', () => {
    expect(consequence({ cp: -20 }, { cp: 80 }, 'black', 'c5', 'Nc6')?.kind).toBe('pawns')
    expect(consequence({ cp: 20 }, { cp: -80 }, 'black', 'c5', 'Nc6')?.kind).toBe('playable')
  })

  it('names forced mates: allowed by the tried move, or missed by it', () => {
    expect(consequence({ cp: 50 }, { mate: -3 }, 'white', 'd3', 'Ng5')).toEqual({ kind: 'allows-mate', text: 'Ng5 allows a forced mate.' })
    expect(consequence({ mate: 2 }, { cp: 300 }, 'white', 'd3', 'Ng5')).toEqual({ kind: 'misses-mate', text: 'Ng5 misses a forced mate.' })
    expect(consequence({ cp: -50 }, { mate: 3 }, 'black', 'c5', 'Nc6')?.kind).toBe('allows-mate')
    expect(consequence({ mate: -2 }, { cp: -300 }, 'black', 'c5', 'Nc6')?.kind).toBe('misses-mate')
    // A decided game counts like a mate.
    expect(consequence({ cp: 0 }, { result: '0-1' }, 'white', 'd3', 'Ng5')?.kind).toBe('allows-mate')
  })

  it('compares two mates for you by speed, as pawns at most', () => {
    expect(consequence({ mate: 2 }, { mate: 5 }, 'white', 'd3', 'Ng5')?.kind).toBe('playable')
  })
})
