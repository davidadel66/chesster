import { describe, expect, it } from 'vitest'
import { BANDS, DEFAULT_BAND } from '../openings'
import { emptyProgress, recordReview, setLevelIndex } from '../progress/progress'
import type { GameSummary, Progress } from '../progress/progress'
import { LEVEL_WINDOW_DAYS, MARGIN, RUN, autoToCache, bandForRating, levelFor, mostPractisedLevel, yourLevel } from './level'

describe("each level's bot rating", () => {
  it('maps back to its own level, so a bot game is filed where it was played', () => {
    for (const band of BANDS) expect(bandForRating(band.botRating)).toBe(band.id)
  })
})

describe('bandForRating', () => {
  it('maps a Lichess-scale rating to the level whose range holds it', () => {
    expect(bandForRating(0)).toBe('u1000')
    expect(bandForRating(999)).toBe('u1000')
    expect(bandForRating(1000)).toBe('1000-1200')
    expect(bandForRating(1199)).toBe('1000-1200')
    expect(bandForRating(1200)).toBe('1200-1400')
    expect(bandForRating(1399)).toBe('1200-1400')
    expect(bandForRating(1400)).toBe('1400-1600')
    expect(bandForRating(1599)).toBe('1400-1600')
    expect(bandForRating(1600)).toBe('1600-1800')
    expect(bandForRating(1799)).toBe('1600-1800')
    expect(bandForRating(1800)).toBe('1800plus')
    expect(bandForRating(2900)).toBe('1800plus')
  })

  it('gives the default level without a rating', () => {
    expect(bandForRating(null)).toBe(DEFAULT_BAND)
  })

  it('reads the ranges from BANDS: each level starts at its min, the lowest at 0', () => {
    expect(BANDS.map((b) => b.min)).toEqual([0, 1000, 1200, 1400, 1600, 1800])
    expect(BANDS[0].min).toBe(0)
    for (let i = 1; i < BANDS.length; i++) expect(BANDS[i].min, 'lowest first').toBeGreaterThan(BANDS[i - 1].min)
    for (const b of BANDS) expect(bandForRating(b.min)).toBe(b.id)
  })
})

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 11)

/** A stored game with what the rule reads: site, speed, your rating (on `side`), and how many days ago. */
function game(
  source: GameSummary['source'],
  speed: string | null,
  rating: number | null,
  daysAgo: number,
  side: 'white' | 'black' = 'white',
): GameSummary {
  return {
    source,
    playedAt: NOW - daysAgo * DAY,
    openingId: 'italian',
    side,
    bandId: '1000-1200',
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

/** A Lichess rapid series, oldest first, one game a day ending today. */
const series = (...ratings: number[]) => ratings.map((r, i) => game('lichess', 'rapid', r, ratings.length - 1 - i))

describe('levelFor: no rating', () => {
  it.each([
    ['no games', []],
    ['bot games only', [game('bot', null, null, 1)]],
    ['bullet only', [game('lichess', 'bullet', 1900, 1), game('chesscom', 'bullet', 1900, 1)]],
    ['games without your rating', [game('lichess', 'rapid', null, 1)]],
    ['games without a speed (stored before game analysis)', [game('lichess', null, 1900, 1)]],
  ])('%s → the default level', (_label, games) => {
    expect(levelFor(games, null, NOW)).toEqual({ bandId: DEFAULT_BAND, source: 'default', rating: null, auto: DEFAULT_BAND })
  })

  it('reads your own side’s rating', () => {
    expect(levelFor([game('lichess', 'rapid', 1900, 1, 'black')], null, NOW).bandId).toBe('1800plus')
  })
})

describe('levelFor: the site', () => {
  it('Lichess over Chess.com when you have eligible Lichess games', () => {
    const games = [game('chesscom', 'rapid', 1500, 1), game('chesscom', 'rapid', 1500, 2), game('lichess', 'rapid', 1300, 30)]
    expect(levelFor(games, null, NOW)).toMatchObject({ bandId: '1200-1400', source: 'auto', rating: { site: 'lichess', value: 1300 } })
  })

  it('Chess.com, converted, when Lichess has only bullet or unrated games', () => {
    const games = [game('lichess', 'bullet', 2200, 1), game('chesscom', 'rapid', 1100, 3)]
    expect(levelFor(games, null, NOW)).toMatchObject({
      bandId: '1400-1600',
      rating: { site: 'chesscom', speed: 'rapid', value: 1504, played: 1100 },
    })
  })

  it('Chess.com rapid 800 is 1200–1400 (about 1282)', () => {
    expect(levelFor([game('chesscom', 'rapid', 800, 3)], null, NOW)).toMatchObject({ bandId: '1200-1400', rating: { value: 1282 } })
  })
})

describe('levelFor: the speed', () => {
  it('the speed with the most games in the last 90 days', () => {
    const old = [100, 101, 102, 103].map((d) => game('lichess', 'blitz', 1900, d))
    const games = [...old, game('lichess', 'blitz', 1900, 1), game('lichess', 'rapid', 1600, 10), game('lichess', 'rapid', 1600, 20)]
    expect(levelFor(games, null, NOW)).toMatchObject({ bandId: '1600-1800', rating: { speed: 'rapid' } })
  })

  it('a tie goes to the speed of the newest game', () => {
    const games = [game('lichess', 'rapid', 1600, 5), game('lichess', 'classical', 1900, 2)]
    expect(levelFor(games, null, NOW)).toMatchObject({ bandId: '1800plus', rating: { speed: 'classical' } })
  })

  it('with no game in 90 days, the same over all games', () => {
    const games = [game('lichess', 'blitz', 1900, 200), game('lichess', 'rapid', 1600, 300), game('lichess', 'rapid', 1600, 301)]
    expect(levelFor(games, null, NOW)).toMatchObject({ bandId: '1600-1800', source: 'auto', rating: { speed: 'rapid' } })
  })

  it('reports the newest game’s rating in that speed, in any order given', () => {
    const games = [game('lichess', 'rapid', 1610, 1), game('lichess', 'rapid', 1590, 9), game('lichess', 'rapid', 1500, 5)]
    expect(levelFor(games, null, NOW).rating).toEqual({ value: 1610, site: 'lichess', speed: 'rapid', played: 1610 })
  })
})

describe('levelFor: hysteresis', () => {
  it('exports its constants', () => {
    expect({ LEVEL_WINDOW_DAYS, MARGIN, RUN }).toEqual({ LEVEL_WINDOW_DAYS: 90, MARGIN: 40, RUN: 3 })
  })

  it('a rating oscillating ±30 around 1400 never moves, whichever side it starts', () => {
    const up = series(1430, 1370, 1430, 1370, 1370, 1370, 1370, 1430)
    expect(levelFor(up, null, NOW).bandId).toBe('1400-1600')
    const down = series(1370, 1430, 1430, 1430, 1430, 1370, 1430)
    expect(levelFor(down, null, NOW).bandId).toBe('1200-1400')
  })

  it('starts at the first game’s level', () => {
    expect(levelFor(series(1900, 1790, 1780), null, NOW).bandId).toBe('1800plus')
  })

  it('three clear games in a row move the level, to the closest of the three', () => {
    expect(levelFor(series(1000, 1900, 1850, 1500), null, NOW).bandId).toBe('1400-1600')
    expect(levelFor(series(1900, 1000, 1200, 1700), null, NOW).bandId, 'down by one').toBe('1600-1800')
    expect(levelFor(series(1600, 1300, 1350, 1340), null, NOW).bandId).toBe('1200-1400')
  })

  it('two clear games and then one not clear do not move it, and the run starts over', () => {
    expect(levelFor(series(1000, 1500, 1500, 1220), null, NOW).bandId).toBe('1000-1200')
    expect(levelFor(series(1000, 1500, 1500, 1220, 1500, 1500), null, NOW).bandId).toBe('1000-1200')
    expect(levelFor(series(1000, 1500, 1500, 1220, 1500, 1500, 1500), null, NOW).bandId).toBe('1400-1600')
  })

  it('a clear game the other way starts a new run', () => {
    expect(levelFor(series(1600, 1300, 1300, 1900, 1300), null, NOW).bandId).toBe('1600-1800')
    expect(levelFor(series(1600, 1300, 1300, 1900, 1900, 1900), null, NOW).bandId).toBe('1800plus')
  })

  it('clear means more than MARGIN outside the range: 1440 is 41 above 1200–1400’s top (1399), 1439 only 40; 1359 is 41 below 1400, 1360 only 40', () => {
    expect(levelFor(series(1200, 1440, 1440, 1440), null, NOW).bandId).toBe('1400-1600')
    expect(levelFor(series(1200, 1439, 1440, 1440), null, NOW).bandId).toBe('1200-1400')
    expect(levelFor(series(1500, 1359, 1359, 1359), null, NOW).bandId).toBe('1200-1400')
    expect(levelFor(series(1500, 1360, 1359, 1359), null, NOW).bandId).toBe('1400-1600')
  })
})

describe('levelFor: a set level', () => {
  it('wins over your rating, and still says what Auto would pick', () => {
    const level = levelFor(series(1650), '1800plus', NOW)
    expect(level).toEqual({ bandId: '1800plus', source: 'set', rating: { value: 1650, site: 'lichess', speed: 'rapid', played: 1650 }, auto: '1600-1800' })
  })

  it('wins without a rating too', () => {
    expect(levelFor([], '1200-1400', NOW)).toMatchObject({ bandId: '1200-1400', source: 'set', auto: DEFAULT_BAND })
  })
})

// Owner's call 1 (decisions.md): before the default, the level you have practised most.
describe('levelFor: the level you practised most', () => {
  it('comes before the default when there is no rating', () => {
    expect(levelFor([], null, NOW, () => '1800plus')).toEqual({ bandId: '1800plus', source: 'practised', rating: null, auto: '1800plus' })
  })

  it('your rating comes before it', () => {
    let asked = false
    const practisedMost = () => ((asked = true), '1800plus' as const)
    expect(levelFor(series(1300), null, NOW, practisedMost)).toMatchObject({ bandId: '1200-1400', source: 'auto' })
    expect(asked, 'not even asked').toBe(false)
  })
})

const reviewed = (p: Progress, key: string, clean = true) => recordReview(p, key, clean, NOW)

describe('mostPractisedLevel', () => {
  it('none without an index or without a reviewed move in it', () => {
    expect(mostPractisedLevel(emptyProgress())).toBeNull()
    expect(mostPractisedLevel(setLevelIndex(emptyProgress(), 'italian', '1800plus', ['a', 'b']))).toBeNull()
  })

  it('the level with the most reviewed moves across openings, a move shared by openings counted once', () => {
    let p = setLevelIndex(emptyProgress(), 'italian', '1200-1400', ['a', 'b'])
    p = setLevelIndex(p, 'scotch', '1200-1400', ['a'])
    p = setLevelIndex(p, 'italian', '1400-1600', ['c', 'd'])
    p = setLevelIndex(p, 'scotch', '1400-1600', ['e'])
    for (const k of ['a', 'b', 'c', 'd']) p = reviewed(p, k)
    expect(mostPractisedLevel(p), '2 against 2').toBe('1200-1400')
    expect(mostPractisedLevel(reviewed(p, 'e', false)), 'a slip is practice too').toBe('1400-1600')
  })
})

describe('yourLevel (what Root shows)', () => {
  const withLevel = (level: Progress['level'], p = emptyProgress()): Progress => ({ ...p, level })

  it('signed out: the record’s games (bot games only, so the default) and the set level', () => {
    expect(yourLevel(emptyProgress(), null, NOW)).toMatchObject({ bandId: DEFAULT_BAND, source: 'default' })
    expect(yourLevel(withLevel({ set: '1800plus', setAt: 1, auto: null }), null, NOW)).toMatchObject({ bandId: '1800plus', source: 'set' })
  })

  it('signed in with the games loaded: the rule over them', () => {
    expect(yourLevel(withLevel({ set: null, setAt: null, auto: '1200-1400' }), series(1650), NOW)).toMatchObject({ bandId: '1600-1800', source: 'auto' })
  })

  it('signed in before the games load: the cached Auto level, then the set level over it', () => {
    expect(yourLevel(withLevel({ set: null, setAt: null, auto: '1800plus' }), 'loading', NOW)).toEqual({ bandId: '1800plus', source: 'auto', rating: null, auto: '1800plus' })
    expect(yourLevel(withLevel({ set: '1200-1400', setAt: 1, auto: '1800plus' }), 'loading', NOW)).toMatchObject({ bandId: '1200-1400', source: 'set', auto: '1800plus' })
    expect(yourLevel(emptyProgress(), 'loading', NOW)).toMatchObject({ bandId: DEFAULT_BAND, source: 'default' })
  })

  it('falls back to the level you practised most', () => {
    const p = reviewed(setLevelIndex(emptyProgress(), 'italian', '1800plus', ['a']), 'a')
    expect(yourLevel(p, null, NOW)).toMatchObject({ bandId: '1800plus', source: 'practised' })
  })
})

describe('autoToCache', () => {
  it('the Auto level when it came from your rating, else none', () => {
    expect(autoToCache(levelFor(series(1650), '1800plus', NOW))).toBe('1600-1800')
    expect(autoToCache(levelFor([], null, NOW, () => '1800plus'))).toBeNull()
    expect(autoToCache(levelFor([], null, NOW))).toBeNull()
  })
})
