import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../progress/progress'
import type { Evaluation } from '../tree/types'
import { ANALYSIS_VERSION, deriveAnalysis } from './derive'
import { ANALYSIS_ENGINE, ANALYSIS_NODES, analysisRow, currentRows, gamesDelta, recomputeRow, sameMoves, workList } from './queue'
import type { AnalysisRow } from './queue'

const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']
const EVALS: Evaluation[] = [20, 30, 25, 40, 35, -90, 60].map((cp) => ({ cp }))
const BEST = [...ITALIAN.map(() => 'a2a3'), null]

const game = (playedAt: number, over: Partial<GameSummary> = {}): GameSummary => ({
  source: 'lichess',
  playedAt,
  openingId: 'italian',
  side: 'white',
  result: 'loss',
  inBookPlies: 4,
  leftFirst: 'you',
  atKey: null,
  atPly: null,
  playedSan: null,
  taughtSan: null,
  nodeId: null,
  needed: [],
  moves: ITALIAN,
  ...over,
})
const row = (id: string, g: GameSummary, over: Partial<AnalysisRow> = {}): AnalysisRow => ({ ...analysisRow(id, g, EVALS, BEST, 0), ...over })

describe('the engine id', () => {
  it('names the lite engine and the node limit, 100,000 per position', () => {
    expect(ANALYSIS_NODES).toBe(100_000)
    expect(ANALYSIS_ENGINE).toBe('sf19-lite/n100000')
  })
})

describe('workList', () => {
  it('lists the games with moves and no analysis, newest first', () => {
    const games = { a: game(1000), b: game(3000), c: game(2000) }
    expect(workList(games, {})).toEqual({ analyse: ['b', 'c', 'a'], recompute: [], done: 0, total: 3 })
  })

  it('leaves out bot games and games without moves; they don’t count', () => {
    const games = { a: game(1000), bot: game(5000, { source: 'bot' }), old: game(4000, { moves: undefined }), empty: game(3000, { moves: [] }) }
    expect(workList(games, {})).toEqual({ analyse: ['a'], recompute: [], done: 0, total: 1 })
  })

  it('skips games analysed by this engine at this version; they count as done', () => {
    const games = { a: game(1000), b: game(2000) }
    expect(workList(games, { a: row('a', games.a) })).toEqual({ analyse: ['b'], recompute: [], done: 1, total: 2 })
  })

  it('re-queues rows by another engine after every unanalysed game, newest first', () => {
    const games = { a: game(1000), b: game(2000), c: game(3000), d: game(4000) }
    const rows = { c: row('c', games.c, { engine: 'sf19-lite/n50000' }), d: row('d', games.d, { engine: 'sf18/n100000' }) }
    expect(workList(games, rows).analyse).toEqual(['b', 'a', 'd', 'c'])
  })

  it('re-queues a row whose evals don’t fit the game’s moves', () => {
    const games = { a: game(1000) }
    expect(workList(games, { a: row('a', games.a, { evals: EVALS.slice(1) }) }).analyse).toEqual(['a'])
  })

  it('recomputes, without the engine, a row of an older derivation version or other book plies', () => {
    const games = { a: game(1000), b: game(2000), c: game(3000) }
    const rows = {
      a: row('a', games.a, { version: ANALYSIS_VERSION - 1 }),
      b: row('b', { ...games.b, inBookPlies: 2 }),
      c: row('c', games.c, { version: ANALYSIS_VERSION + 1 }), // a newer app wrote it: current
    }
    expect(workList(games, rows)).toEqual({ analyse: [], recompute: ['b', 'a'], done: 1, total: 3 })
  })

  it('never recomputes a row a newer app wrote, even when the book plies changed (it would write it back older)', () => {
    const games = { a: game(1000) }
    const rows = { a: row('a', { ...games.a, inBookPlies: 2 }, { version: ANALYSIS_VERSION + 1 }) }
    expect(workList(games, rows)).toEqual({ analyse: [], recompute: [], done: 1, total: 1 })
  })

  it('compares the book plies as the stages store them: never past the game’s end', () => {
    const games = { a: game(1000, { inBookPlies: 9 }) }
    expect(workList(games, { a: row('a', games.a) }).recompute).toEqual([])
  })

  it('ignores rows without a game', () => {
    expect(workList({}, { gone: row('gone', game(1)) })).toEqual({ analyse: [], recompute: [], done: 0, total: 0 })
  })
})

describe('analysisRow', () => {
  it('derives the analysis from the engine’s evals and best moves, stamped with the engine, version and time', () => {
    const g = game(1000, { side: 'black', result: 'win' })
    const derived = deriveAnalysis({ moves: ITALIAN, evals: EVALS, best: BEST, bookPlies: 4, side: 'black', result: 'win' })
    expect(analysisRow('a', g, EVALS, BEST, Date.UTC(2026, 10, 10, 12))).toEqual({
      id: 'a',
      engine: ANALYSIS_ENGINE,
      version: ANALYSIS_VERSION,
      analysed_at: '2026-11-10T12:00:00.000Z',
      evals: EVALS,
      best: BEST,
      ...derived,
    })
  })
})

describe('recomputeRow', () => {
  it('re-derives from the stored evals with the game’s book plies today, at this version, keeping the engine', () => {
    const g = game(1000)
    const old = row('a', { ...g, inBookPlies: 2 }, { version: 0, engine: ANALYSIS_ENGINE })
    const fresh = recomputeRow(old, g, Date.UTC(2026, 10, 11))
    expect(fresh).toEqual({ ...analysisRow('a', g, EVALS, BEST, Date.UTC(2026, 10, 11)) })
    expect(fresh.stages.book).toBe(4)
  })
})

describe('gamesDelta', () => {
  const before = { a: game(1000), b: game(2000) }

  it('adds the new games, newest first', () => {
    expect(gamesDelta(before, { ...before, c: game(3000), d: game(5000), e: game(4000) })).toEqual({ add: ['d', 'e', 'c'], drop: [] })
  })

  it('adds a game whose moves changed, and none read again unchanged (new objects, the same moves)', () => {
    const now = { a: game(1000, { moves: [...ITALIAN] }), b: game(2000, { moves: [...ITALIAN, 'd2d3'] }) }
    expect(gamesDelta(before, now)).toEqual({ add: ['b'], drop: [] })
  })

  it('leaves a game alone when only its book depth changed (the recompute pass takes it)', () => {
    expect(gamesDelta(before, { a: game(1000, { inBookPlies: 2 }), b: game(2000) })).toEqual({ add: [], drop: [] })
  })

  it('drops the games that are gone', () => {
    expect(gamesDelta(before, { b: game(2000), c: game(500) })).toEqual({ add: ['c'], drop: ['a'] })
  })

  it('never adds a bot game or a game without moves; a game that lost its moves is dropped', () => {
    const now = { ...before, bot: game(9000, { source: 'bot' }), bare: game(8000, { moves: undefined }), none: game(7000, { moves: [] }) }
    expect(gamesDelta(before, now)).toEqual({ add: [], drop: [] })
    expect(gamesDelta(now, before), 'they were never the queue’s to drop').toEqual({ add: [], drop: [] })
    expect(gamesDelta(before, { a: game(1000, { moves: undefined }), b: game(2000) })).toEqual({ add: [], drop: ['a'] })
  })

  it('a game that gained its moves is added', () => {
    expect(gamesDelta({ a: game(1000, { moves: undefined }) }, { a: game(1000) })).toEqual({ add: ['a'], drop: [] })
  })
})

describe('sameMoves', () => {
  it('compares the moves themselves', () => {
    expect(sameMoves(ITALIAN, [...ITALIAN])).toBe(true)
    expect(sameMoves(ITALIAN, ITALIAN.slice(0, 5))).toBe(false)
    expect(sameMoves(ITALIAN, [...ITALIAN.slice(0, 5), 'd7d6'])).toBe(false)
    expect(sameMoves(undefined, undefined)).toBe(true)
    expect(sameMoves(undefined, [])).toBe(true)
  })
})

describe('currentRows', () => {
  const before = { a: game(1000), b: game(2000) }
  const rows = { a: row('a', before.a), b: row('b', before.b) }

  it('is the same rows while every game is there with the same moves (read again, a new book depth, a new game)', () => {
    expect(currentRows(rows, before, { a: game(1000, { moves: [...ITALIAN] }), b: game(2000, { inBookPlies: 2 }), c: game(3000) })).toBe(rows)
  })

  it('drops the rows of games that are gone', () => {
    expect(currentRows(rows, before, { b: game(2000) })).toEqual({ b: rows.b })
  })

  it('drops the row of a game whose moves changed, also to as many moves (its evals are another game’s)', () => {
    const now = { a: game(1000, { moves: [...ITALIAN.slice(0, 5), 'd7d6'] }), b: game(2000) }
    expect(currentRows(rows, before, now)).toEqual({ b: rows.b })
    expect(workList(now, currentRows(rows, before, now)).analyse).toEqual(['a'])
  })

  it('keeps the row of a game that wasn’t known before (another tab analysed it first)', () => {
    expect(currentRows(rows, { b: before.b }, before)).toBe(rows)
  })
})
