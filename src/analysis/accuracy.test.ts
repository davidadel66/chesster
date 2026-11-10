import { describe, expect, it } from 'vitest'
import type { Evaluation } from '../tree/types'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import { gameAccuracy } from './accuracy'

const cps = (...values: number[]): Evaluation[] => values.map((cp) => ({ cp }))

describe('game accuracy', () => {
  it('matches Lichess’s for real games from the same evals', () => {
    // https://lichess.org/HqjDTU4A: White 84, Black 79; https://lichess.org/kAdOQKeh: 89, 93
    for (const game of LICHESS_GAMES) {
      const evals: Evaluation[] = [{ cp: 15 }, ...game.evals] // Lichess's legacyInitial
      const { white, black } = gameAccuracy(evals)
      // the ticket asks within 1 point; the port rounds to Lichess's numbers exactly
      expect(Math.round(white!), game.id).toBe(game.accuracy.white)
      expect(Math.round(black!), game.id).toBe(game.accuracy.black)
    }
  })

  it('is the mean of the volatility-weighted mean and the harmonic mean (hand calculation)', () => {
    // White plays 0 → −300 on its second move (accuracy 32.398); its window's Win% (50, 24.887) has a
    // standard deviation of 12.56, clamped to 12; the quiet moves weigh 0.5.
    // Weighted (100·0.5 + 32.398·12) / 12.5 = 35.102; harmonic 2 / (1/100 + 1/32.398) = 48.940.
    const { white, black } = gameAccuracy(cps(0, 0, 0, -300, -300))
    expect(white).toBeCloseTo(42.0213, 3)
    expect(black).toBe(100)
  })

  it('a side without moves has none', () => {
    expect(gameAccuracy(cps(0, 20))).toEqual({ white: 100, black: null })
    expect(gameAccuracy(cps(0))).toEqual({ white: null, black: null })
  })

  it('restricted to some plies, keeps the whole game’s windows', () => {
    // Plies 2–3 alone: White's one move there is its whole accuracy.
    const evals = cps(0, 0, 0, -300, -300)
    const { white } = gameAccuracy(evals, (ply) => ply >= 2)
    expect(white).toBeCloseTo(32.3981, 3)
    // The weights come from the whole game's windows (62 plies: 6 positions), not the stage's own (2):
    // White's blunder at ply 60 weighs 9.36 (the standard deviation of 50 ×5 and 24.887), not 12.
    const long = [...cps(...Array.from({ length: 61 }, () => 0)), ...cps(-300, -300)]
    const stage = gameAccuracy(long, (ply) => ply >= 58)
    const a = 32.3981 // White's accuracy on the blunder
    const sd = Math.sqrt((5 * (50 - 45.8145) ** 2 + (24.8874 - 45.8145) ** 2) / 6)
    const weighted = (100 * 0.5 + a * sd) / (0.5 + sd)
    const harmonic = 2 / (1 / 100 + 1 / a)
    expect(stage.white).toBeCloseTo((weighted + harmonic) / 2, 2)
    expect(stage.white).not.toBeCloseTo(gameAccuracy(long.slice(58)).white!, 2)
  })
})
