import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../progress/progress'
import { ratingChips } from './ratings'

const DAY = 86_400_000
const T = Date.UTC(2026, 10, 10)

/** A stored game with just what the chip reads; `rating` is the player's (on `side`), the opponent gets 1500. */
function game(source: GameSummary['source'], speed: GameSummary['speed'], playedAt: number, rating: number | null, side: 'white' | 'black' = 'white'): GameSummary {
  return {
    source,
    playedAt,
    openingId: 'italian',
    side,
    bandId: '1400-1800',
    result: 'win',
    inBookPlies: 6,
    leftFirst: 'opponent',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: null,
    needed: [],
    speed,
    ratings: side === 'white' ? { white: rating, black: 1500 } : { white: 1500, black: rating },
  }
}

describe('ratingChips', () => {
  it('is empty with no rated games', () => {
    expect(ratingChips([])).toEqual([])
    expect(ratingChips([game('lichess', 'blitz', T, null), game('bot', null, T, null)])).toEqual([])
  })

  it('reads the player’s own side, the newest game’s rating, and the change against the newest game at least 30 days older', () => {
    const games = [
      game('lichess', 'blitz', T, 1847, 'black'),
      game('lichess', 'blitz', T - 10 * DAY, 1830),
      game('lichess', 'blitz', T - 31 * DAY, 1835),
      game('lichess', 'blitz', T - 60 * DAY, 1700),
    ]
    expect(ratingChips(games)).toEqual([{ site: 'lichess', speed: 'blitz', rating: 1847, change: 12, games: 4 }])
  })

  it('has no change when no game is 30 days older', () => {
    expect(ratingChips([game('chesscom', 'rapid', T, 1720), game('chesscom', 'rapid', T - 29 * DAY, 1700)])).toEqual([
      { site: 'chesscom', speed: 'rapid', rating: 1720, change: null, games: 2 },
    ])
  })

  it('one chip per site, its most-played speed (a tie goes to the speed played last); Lichess first', () => {
    const games = [
      game('chesscom', 'blitz', T - 2 * DAY, 1600),
      game('chesscom', 'rapid', T - DAY, 1700),
      game('lichess', 'blitz', T, 1900),
      game('lichess', 'rapid', T - DAY, 1800),
      game('lichess', 'rapid', T - 2 * DAY, 1790),
    ]
    expect(ratingChips(games)).toEqual([
      { site: 'lichess', speed: 'rapid', rating: 1800, change: null, games: 2 },
      { site: 'chesscom', speed: 'rapid', rating: 1700, change: null, games: 1 },
    ])
  })

  it('skips games without a speed or the player’s rating (stored before game analysis)', () => {
    const old = { ...game('lichess', 'blitz', T + DAY, 1), speed: undefined, ratings: undefined }
    expect(ratingChips([old, game('lichess', 'classical', T, 2000)])).toEqual([{ site: 'lichess', speed: 'classical', rating: 2000, change: null, games: 1 }])
  })
})
