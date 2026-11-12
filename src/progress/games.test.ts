import { describe, expect, it } from 'vitest'
import {
  addGames,
  emptyProgress,
  forgetLichess,
  gamesFor,
  newestImportedAt,
  parseProgress,
  serializeProgress,
  setLichess,
} from './progress'
import type { GameSummary } from './progress'

const game = (over: Partial<GameSummary>): GameSummary => ({
  source: 'lichess',
  playedAt: 1,
  openingId: 'italian',
  side: 'white',
  bandId: '1400-1600',
  result: 'win',
  inBookPlies: 6,
  leftFirst: 'line-ended',
  atKey: null,
  atPly: null,
  playedSan: null,
  taughtSan: null,
  nodeId: null,
  needed: [],
  ...over,
})

describe('games in the record', () => {
  it('starts with no account and no games, and parses old records with those defaults', () => {
    const p = emptyProgress()
    expect(p.lichess).toBeNull()
    expect(p.games).toEqual({})
    const old = JSON.stringify({ version: 1, moves: {}, index: {}, days: {}, goal: 20 })
    expect(parseProgress(old).games).toEqual({})
    expect(parseProgress(old).lichess).toBeNull()
  })

  it('adds games by id without overwriting the ones already there', () => {
    let p = addGames(emptyProgress(), { a: game({ playedAt: 10 }) })
    p = addGames(p, { a: game({ playedAt: 99 }), b: game({ playedAt: 20 }) })
    expect(Object.keys(p.games).sort()).toEqual(['a', 'b'])
    expect(p.games.a.playedAt).toBe(10)
  })

  it('remembers the account, the newest imported game, and forgets both (bot games stay)', () => {
    let p = setLichess(emptyProgress(), 'DavidB', 5_000)
    expect(p.lichess).toEqual({ username: 'DavidB', importedAt: 5_000 })
    p = addGames(p, { a: game({ playedAt: 10 }), b: game({ playedAt: 30 }), bot1: game({ source: 'bot', playedAt: 40 }) })
    expect(newestImportedAt(p)).toBe(30)
    p = forgetLichess(p)
    expect(p.lichess).toBeNull()
    expect(Object.keys(p.games)).toEqual(['bot1'])
    expect(newestImportedAt(p)).toBeNull()
  })

  it('lists an opening and side newest first, and survives a round trip', () => {
    let p = addGames(emptyProgress(), {
      a: game({ playedAt: 10 }),
      b: game({ playedAt: 30, leftFirst: 'you', atKey: 'k', atPly: 6, playedSan: 'a3', taughtSan: 'Ng5', nodeId: 'g8f6', needed: [{ key: 'k|a', label: '1.e4' }] }),
      c: game({ playedAt: 20, side: 'black', openingId: 'sicilian' }),
      d: game({ source: 'bot', playedAt: 40, oobLoss: 35.5, oobBlunders: 1, moves: ['e2e4'] }),
    })
    p = setLichess(p, 'x', 1)
    expect(gamesFor(p, 'italian', 'white').map((g) => g.playedAt)).toEqual([40, 30, 10])
    expect(parseProgress(serializeProgress(p))).toEqual(p)
  })

  it('keeps a game’s speed, clock and ratings through a round trip; games stored without them still load', () => {
    const p = addGames(emptyProgress(), {
      a: game({ speed: 'rapid', clock: '600+5', ratings: { white: 1500, black: null } }),
      bot: game({ source: 'bot', speed: null, clock: null, ratings: { white: null, black: null } }),
      old: game({}),
    })
    expect(parseProgress(serializeProgress(p))).toEqual(p)
    const damaged = (over: object) => JSON.stringify({ version: 1, moves: {}, index: {}, games: { a: { ...game({}), ...over } } })
    expect(parseProgress(damaged({ speed: 'bullet' })).games).toEqual({})
    expect(parseProgress(damaged({ clock: 180 })).games).toEqual({})
    expect(parseProgress(damaged({ ratings: { white: '1500', black: null } })).games).toEqual({})
  })

  it('drops only a game whose level this app does not know (auto-level ticket 02)', () => {
    const text = JSON.stringify({ version: 1, moves: {}, index: { italian: { '1000-1200': ['a'] } }, games: { a: game({}), b: game({ bandId: 'u800' as never }) } })
    const p = parseProgress(text)
    expect(p.games).toEqual({ a: game({}) })
    expect(p.index).toEqual({ italian: { '1000-1200': ['a'] } })
  })

  it('ignores a record whose games are damaged', () => {
    const bad = JSON.stringify({ version: 1, moves: {}, index: {}, games: { a: { source: 'lichess' } } })
    expect(parseProgress(bad).games).toEqual({})
    const badAccount = JSON.stringify({ version: 1, moves: {}, index: {}, lichess: { username: 3 } })
    expect(parseProgress(badAccount).lichess).toBeNull()
  })
})

describe('the punish index', () => {
  it('is written with the index, counts separately as punish mastery, and joins the due counts', async () => {
    const { setLevelIndex, punishMastery, mastery, dueCount, dueTotal } = await import('./progress')
    let p = setLevelIndex(emptyProgress(), 'italian', '1000-1200', ['a|1', 'b|2'], ['c|3', 'd|4'])
    expect(p.index.italian['1000-1200']).toEqual(['a|1', 'b|2'])
    expect(p.punishIndex.italian['1000-1200']).toEqual(['c|3', 'd|4'])
    expect(mastery(p, 'italian', '1000-1200')).toEqual({ known: 0, total: 2 })
    expect(punishMastery(p, 'italian', '1000-1200')).toEqual({ known: 0, total: 2 })
    const now = new Date(2026, 9, 6, 12).getTime()
    p = { ...p, ...(await import('./progress')).recordReview(p, 'c|3', false, now) }
    expect(dueCount(p, 'italian', '1000-1200', now)).toBe(1)
    expect(dueTotal(p, now)).toBe(1)
    // Without punish keys the punish index is left alone.
    p = setLevelIndex(p, 'italian', '1000-1200', ['a|1'])
    expect(p.punishIndex.italian['1000-1200']).toEqual(['c|3', 'd|4'])
    expect(parseProgress(serializeProgress(p))).toEqual(p)
    expect(parseProgress(JSON.stringify({ version: 1, moves: {}, index: {} })).punishIndex).toEqual({})
  })
})

describe('a fuller day', () => {
  it('counts punish reviews and bot games per day, knows a full day, and toasts it once', async () => {
    const { recordReview, recordGame, dayExtras, isFullDay, celebrateFullDay, setGoal } = await import('./progress')
    const now = new Date(2026, 9, 6, 12).getTime()
    let p = setGoal(emptyProgress(), 10, now)
    for (let i = 0; i < 9; i++) p = recordReview(p, `m${i}|a`, true, now)
    expect(dayExtras(p, now)).toEqual({ punishes: 0, games: 0 })
    expect(isFullDay(p, now)).toBe(false)
    p = recordReview(p, 'x|p', true, now, 'punish') // the 10th review meets the goal; it is a punish too
    expect(dayExtras(p, now)).toEqual({ punishes: 1, games: 0 })
    expect(isFullDay(p, now)).toBe(false)
    expect(celebrateFullDay(p, now)).toBeNull()
    p = recordGame(p, now)
    expect(dayExtras(p, now)).toEqual({ punishes: 1, games: 1 })
    expect(isFullDay(p, now)).toBe(true)
    const marked = celebrateFullDay(p, now)
    expect(marked?.celebrated.fullDay).toBe('2026-10-06')
    expect(celebrateFullDay(marked!, now)).toBeNull()
    // Another day starts empty, and the record round-trips.
    expect(dayExtras(marked!, now + 86_400_000)).toEqual({ punishes: 0, games: 0 })
    expect(parseProgress(serializeProgress(marked!))).toEqual(marked)
    // An old tally without the extras parses with none.
    const old = JSON.stringify({ version: 1, moves: {}, index: {}, days: { '2026-10-06': { reviews: 3, goal: 20 } } })
    expect(dayExtras(parseProgress(old), now)).toEqual({ punishes: 0, games: 0 })
  })
})
