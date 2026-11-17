import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../progress/progress'
import { DEFAULT_BOT_RATING, RATING_WINDOW_DAYS, botRatingFor, yourRating } from './rating'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 16)

/** A stored game with what the rule reads: site, speed, your rating (on `side`), and how many days ago. */
function game(source: GameSummary['source'], speed: string | null, rating: number | null, daysAgo: number, side: 'white' | 'black' = 'white'): GameSummary {
  return {
    source,
    playedAt: NOW - daysAgo * DAY,
    openingId: 'italian',
    side,
    result: 'win',
    inBookPlies: 6,
    leftFirst: 'opponent',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: null,
    needed: [],
    speed: speed as GameSummary['speed'],
    ratings: side === 'white' ? { white: rating, black: 1500 } : { white: 1500, black: rating },
  }
}

describe('yourRating: none', () => {
  it.each([
    ['no games', []],
    ['bot games only', [game('bot', null, null, 1), game('bot', 'rapid', 1900, 1)]],
    ['bullet only', [game('lichess', 'bullet', 1900, 1), game('chesscom', 'bullet', 1900, 1)]],
    ['games without your rating', [game('lichess', 'rapid', null, 1), game('chesscom', null, 1200, 1)]],
  ])('%s → null', (_, games) => {
    expect(yourRating(games, NOW)).toBeNull()
  })
})

describe('yourRating: the site', () => {
  it('prefers Lichess when you have any eligible Lichess game, even an old one', () => {
    const games = [game('chesscom', 'rapid', 1100, 1), game('chesscom', 'rapid', 1100, 2), game('lichess', 'blitz', 1700, 400)]
    expect(yourRating(games, NOW)).toBe(1700)
  })

  it('falls back to Chess.com, converted to Lichess’s scale', () => {
    expect(yourRating([game('chesscom', 'rapid', 1100, 1)], NOW)).toBe(1504)
    expect(yourRating([game('chesscom', 'blitz', 692, 1)], NOW)).toBe(1222)
    expect(yourRating([game('chesscom', 'rapid', 692, 1)], NOW)).toBe(1202)
  })

  it('ignores bot games and bullet when choosing the site', () => {
    const games = [game('lichess', 'bullet', 2000, 1), game('bot', 'rapid', 2000, 1), game('chesscom', 'rapid', 1100, 3)]
    expect(yourRating(games, NOW)).toBe(1504)
  })
})

describe('yourRating: the speed', () => {
  it(`takes the speed played most in the last ${RATING_WINDOW_DAYS} days`, () => {
    const games = [game('lichess', 'blitz', 1500, 1), game('lichess', 'rapid', 1650, 5), game('lichess', 'rapid', 1640, 6)]
    expect(yourRating(games, NOW)).toBe(1650)
  })

  it('counts only the window: older games of another speed don’t outvote it', () => {
    const old = [100, 101, 102].map((d) => game('lichess', 'blitz', 1500, d))
    expect(yourRating([...old, game('lichess', 'rapid', 1650, 10)], NOW)).toBe(1650)
  })

  it('the window is inclusive at 90 days', () => {
    const games = [game('lichess', 'blitz', 1500, RATING_WINDOW_DAYS), game('lichess', 'blitz', 1510, RATING_WINDOW_DAYS - 1), game('lichess', 'rapid', 1650, 10)]
    expect(yourRating(games, NOW)).toBe(1510)
  })

  it('a tie goes to the speed of the newest game', () => {
    const games = [game('lichess', 'blitz', 1500, 2), game('lichess', 'rapid', 1650, 1)]
    expect(yourRating(games, NOW)).toBe(1650)
    const swapped = [game('lichess', 'blitz', 1500, 1), game('lichess', 'rapid', 1650, 2)]
    expect(yourRating(swapped, NOW)).toBe(1500)
  })

  it(`with none in ${RATING_WINDOW_DAYS} days, the speed played most over all your games`, () => {
    const games = [game('lichess', 'blitz', 1500, 200), game('lichess', 'classical', 1800, 300), game('lichess', 'classical', 1790, 310)]
    expect(yourRating(games, NOW)).toBe(1800)
  })

  it('takes that speed’s newest game’s rating, whatever order they come in, on either side', () => {
    const games = [game('lichess', 'rapid', 1600, 1, 'black'), game('lichess', 'rapid', 1500, 30), game('lichess', 'rapid', 1550, 3)]
    expect(yourRating(games, NOW)).toBe(1600)
  })
})

describe('botRatingFor', () => {
  it('rounds your rating to the nearest 50', () => {
    expect(botRatingFor(1650)).toBe(1650)
    expect(botRatingFor(1504)).toBe(1500)
    expect(botRatingFor(1524)).toBe(1500)
    expect(botRatingFor(1525)).toBe(1550)
    expect(botRatingFor(1202)).toBe(1200)
    expect(botRatingFor(1222)).toBe(1200)
  })

  it('is 1100 without one', () => {
    expect(DEFAULT_BOT_RATING).toBe(1100)
    expect(botRatingFor(null)).toBe(1100)
  })
})
