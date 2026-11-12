import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../progress/progress'
import type { Evaluation } from '../tree/types'
import { ANALYSIS_VERSION, deriveAnalysis } from './derive'
import { ANALYSIS_ENGINE, ANALYSIS_NODES, analysisRow, recomputeRow, workList } from './queue'
import type { AnalysisRow } from './queue'

const ITALIAN = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6']
const EVALS: Evaluation[] = [20, 30, 25, 40, 35, -90, 60].map((cp) => ({ cp }))
const BEST = [...ITALIAN.map(() => 'a2a3'), null]

const game = (playedAt: number, over: Partial<GameSummary> = {}): GameSummary => ({
  source: 'lichess',
  playedAt,
  openingId: 'italian',
  side: 'white',
  bandId: '1400-1600',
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
