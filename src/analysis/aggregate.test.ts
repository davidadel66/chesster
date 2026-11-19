import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../progress/progress'
import {
  listedGames,
  DEFAULT_FILTERS,
  analysedGames,
  filterGames,
  filtersQuery,
  focusOf,
  foldDue,
  formatPawns,
  headline,
  insight,
  newerRows,
  openingLabel,
  openingOnSide,
  parseFilters,
  stageMeta,
  stageValue,
  stageRows,
} from './aggregate'
import type { AnalysedGame } from './aggregate'
import type { StageTotals } from './derive'
import type { AnalysisRow } from './queue'
import type { StageBounds, StageName } from './stages'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 10)

const totals = (over: Partial<StageTotals> = {}): StageTotals => ({ moves: 0, accuracy: null, evalChange: 0, inaccuracies: 0, errors: 0, blunders: 0, ...over })

interface Spec {
  id?: string
  daysAgo?: number
  source?: GameSummary['source']
  openingId?: string
  side?: GameSummary['side']
  speed?: GameSummary['speed']
  result?: GameSummary['result']
  bounds?: StageBounds
  stages?: Partial<Record<StageName, Partial<StageTotals>>>
  accuracyAfterBook?: number | null
  turningPoint?: AnalysisRow['summary']['turningPoint']
}

let n = 0
/** One analysed game: a summary and a row whose stage totals are given outright (the derivation has its own tests). */
function game(spec: Spec = {}): AnalysedGame {
  const id = spec.id ?? `g${++n}`
  const bounds = spec.bounds ?? { book: 8, middlegame: 20, endgame: 60, plies: 80 }
  const summary = {
    source: spec.source ?? 'lichess',
    playedAt: NOW - (spec.daysAgo ?? 1) * DAY,
    openingId: spec.openingId ?? 'italian',
    side: spec.side ?? 'white',
    result: spec.result ?? 'win',
    inBookPlies: bounds.book,
    leftFirst: 'you',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: null,
    needed: [],
    moves: Array.from({ length: bounds.plies }, () => 'e2e4'),
    speed: spec.speed === undefined ? 'blitz' : spec.speed,
  } as GameSummary
  const st = spec.stages ?? {}
  const row = {
    id,
    engine: 'sf19-lite/n100000',
    version: 1,
    analysed_at: new Date(NOW).toISOString(),
    evals: Array.from({ length: bounds.plies + 1 }, () => ({ cp: 0 })),
    best: Array.from({ length: bounds.plies + 1 }, () => null),
    grades: [],
    stages: bounds,
    summary: {
      stages: { book: totals(st.book), afterBook: totals(st.afterBook), middlegame: totals(st.middlegame), endgame: totals(st.endgame) },
      accuracy: { white: 80, black: 80 },
      accuracyAfterBook: spec.accuracyAfterBook === undefined ? 80 : spec.accuracyAfterBook,
      turningPoint: spec.turningPoint ?? null,
    },
  } as AnalysisRow
  return { id, game: summary, row }
}

const many = (k: number, spec: Spec = {}) => Array.from({ length: k }, () => game(spec))

describe('filters in the URL', () => {
  it('defaults to 3 months, both sides, every opening, both sites, every speed; the defaults write nothing', () => {
    expect(parseFilters('')).toEqual(DEFAULT_FILTERS)
    expect(DEFAULT_FILTERS).toEqual({ range: '3m', side: 'both', opening: 'all', site: 'both', speed: 'all' })
    expect(filtersQuery(DEFAULT_FILTERS)).toBe('')
  })

  it('round-trips every filter', () => {
    const f = { range: '1y', side: 'black', opening: 'sicilian', site: 'chesscom', speed: 'rapid' } as const
    expect(filtersQuery(f)).toBe('range=1y&side=black&opening=sicilian&site=chesscom&speed=rapid')
    expect(parseFilters(filtersQuery(f))).toEqual(f)
  })

  it('an opening the side doesn’t play is dropped', () => {
    expect(parseFilters('side=black&opening=italian')).toEqual({ ...DEFAULT_FILTERS, side: 'black' })
    expect(parseFilters('side=white&opening=italian').opening).toBe('italian')
  })

  it('an unknown value falls back to its default; an unknown opening id is kept out', () => {
    expect(parseFilters('range=5y&side=red&opening=nope&site=x&speed=bullet')).toEqual(DEFAULT_FILTERS)
  })
})

describe('openingOnSide', () => {
  it('an opening fits both sides and its own', () => {
    expect(openingOnSide('sicilian', 'both')).toBe(true)
    expect(openingOnSide('sicilian', 'black')).toBe(true)
    expect(openingOnSide('sicilian', 'white')).toBe(false)
  })
})

describe('analysedGames', () => {
  it('joins each game with its row, newest first; bot games, games without moves or a row, and rows that don’t fit are left out', () => {
    const a = game({ id: 'a', daysAgo: 3 })
    const b = game({ id: 'b', daysAgo: 1 })
    const bot = game({ id: 'bot', source: 'bot' })
    const noRow = game({ id: 'norow' })
    const misfit = game({ id: 'misfit' })
    const games = { a: a.game, b: b.game, bot: bot.game, norow: noRow.game, misfit: { ...misfit.game, moves: ['e2e4'] }, old: { ...a.game, moves: undefined } }
    const rows = { a: a.row, b: b.row, bot: bot.row, misfit: misfit.row, old: { ...a.row, id: 'old' } }
    expect(analysedGames(games, rows).map((g) => g.id)).toEqual(['b', 'a'])
  })
})

describe('listedGames', () => {
  it('is every game the page is over, newest first, with or without a row: bot games and games without moves are left out', () => {
    const a = game({ id: 'a', daysAgo: 3 })
    const b = game({ id: 'b', daysAgo: 1 })
    const bot = game({ id: 'bot', source: 'bot' })
    const games = { a: a.game, b: b.game, bot: bot.game, old: { ...a.game, moves: undefined } }
    expect(listedGames(games)).toEqual([
      { id: 'b', game: b.game },
      { id: 'a', game: a.game },
    ])
    expect(filterGames(listedGames(games), { ...DEFAULT_FILTERS, range: '30d' }, NOW + 28 * DAY).map((g) => g.id), 'the filters take them too').toEqual(['b'])
  })
})

describe('filterGames', () => {
  const list = [
    game({ id: 'recent', daysAgo: 5 }),
    game({ id: 'twoMonths', daysAgo: 60, source: 'chesscom', speed: 'rapid' }),
    game({ id: 'halfYear', daysAgo: 180, openingId: 'sicilian', side: 'black', speed: 'classical' }),
    game({ id: 'twoYears', daysAgo: 800 }),
  ]
  const ids = (f: Partial<typeof DEFAULT_FILTERS>) => filterGames(list, { ...DEFAULT_FILTERS, ...f }, NOW).map((g) => g.id)

  it('by time range: 30 days, 3 months, a year', () => {
    expect(ids({ range: '30d' })).toEqual(['recent'])
    expect(ids({})).toEqual(['recent', 'twoMonths'])
    expect(ids({ range: '1y' })).toEqual(['recent', 'twoMonths', 'halfYear'])
  })

  it('by side, opening, site and speed', () => {
    expect(ids({ range: '1y', side: 'black' })).toEqual(['halfYear'])
    expect(ids({ range: '1y', opening: 'italian' })).toEqual(['recent', 'twoMonths'])
    expect(ids({ range: '1y', site: 'chesscom' })).toEqual(['twoMonths'])
    expect(ids({ range: '1y', site: 'lichess' })).toEqual(['recent', 'halfYear'])
    expect(ids({ range: '1y', speed: 'classical' })).toEqual(['halfYear'])
  })
})

describe('headline', () => {
  it('counts the games and W–D–L, scores wins plus half the draws, and weighs accuracy after book by your moves there', () => {
    const list = [
      game({ result: 'win', accuracyAfterBook: 90, stages: { afterBook: { moves: 10 }, middlegame: { moves: 20 } } }),
      game({ result: 'draw', accuracyAfterBook: 60, stages: { afterBook: { moves: 10 } } }),
      game({ result: 'loss', accuracyAfterBook: null }),
      game({ result: 'loss', accuracyAfterBook: 70, stages: { afterBook: { moves: 0 } } }),
    ]
    const h = headline(list)
    expect(h).toMatchObject({ games: 4, wins: 1, draws: 1, losses: 2 })
    expect(h.score).toBeCloseTo(37.5)
    expect(h.accuracyAfterBook).toBeCloseTo((90 * 30 + 60 * 10) / 40)
  })

  it('has no score or accuracy without games', () => {
    expect(headline([])).toMatchObject({ games: 0, score: null, accuracyAfterBook: null, insight: 'Not enough analysed games yet' })
  })
})

describe('insight', () => {
  it('under 5 games: not enough yet', () => {
    expect(insight(many(4))).toBe('Not enough analysed games yet')
  })

  it('names the stage after the book that loses the most eval a game', () => {
    const list = many(5, { stages: { afterBook: { evalChange: -0.2 }, middlegame: { evalChange: -0.6 }, endgame: { evalChange: 0.4 } } })
    expect(insight(list)).toBe('You lose most in the middlegame: −0.6 a game.')
  })

  it('names every stage that ties for the most at one decimal', () => {
    const two = many(5, { stages: { afterBook: { evalChange: -0.52 }, middlegame: { evalChange: -0.48 }, endgame: { evalChange: 0.4 } } })
    expect(insight(two)).toBe('You lose most after the book and in the middlegame: −0.5 a game each.')
    const three = many(5, { stages: { afterBook: { evalChange: -0.5 }, middlegame: { evalChange: -0.5 }, endgame: { evalChange: -0.5 } } })
    expect(insight(three)).toBe('You lose most after the book, in the middlegame and in the endgame: −0.5 a game each.')
  })

  it('leaves out a stage reached by fewer than 5 games, and the book', () => {
    const list = [
      ...many(5, { bounds: { book: 8, middlegame: 30, endgame: 30, plies: 30 }, stages: { book: { evalChange: -3 }, afterBook: { evalChange: -0.3 } } }),
      game({ stages: { afterBook: { evalChange: -0.3 }, endgame: { evalChange: -4 } } }),
    ]
    expect(insight(list)).toBe('You lose most after the book: −0.3 a game.')
  })

  it('adds how many of your losses and draws turned there, from 3 such games', () => {
    const lost = { result: 'loss' as const, stages: { middlegame: { evalChange: -0.2 }, endgame: { evalChange: -1 } } }
    const list = [
      ...many(2, { ...lost, turningPoint: { ply: 70, stage: 'endgame' } }),
      game({ ...lost, turningPoint: { ply: 30, stage: 'middlegame' } }),
      ...many(2, { result: 'win', stages: { middlegame: { evalChange: -0.2 }, endgame: { evalChange: -1 } } }),
    ]
    expect(insight(list)).toBe('You lose most in the endgame: −1.0 a game, and 2 of your 3 losses turned there.')
    const withDraw = [...list.slice(0, 4), game({ result: 'draw', turningPoint: { ply: 70, stage: 'endgame' }, stages: lost.stages })]
    expect(insight(withDraw)).toBe('You lose most in the endgame: −1.0 a game, and 3 of your 4 losses and draws turned there.')
    const twoNotWon = [...list.slice(1), game({ result: 'win', stages: lost.stages })]
    expect(insight(twoNotWon)).toBe('You lose most in the endgame: −1.0 a game.') // 2 not won: too few
  })

  it('on a tie, counts the games that turned in any of the tied stages', () => {
    const lost = { result: 'loss' as const, stages: { afterBook: { evalChange: -0.5 }, middlegame: { evalChange: -0.5 } } }
    const list = [
      game({ ...lost, turningPoint: { ply: 10, stage: 'afterBook' } }),
      game({ ...lost, turningPoint: { ply: 30, stage: 'middlegame' } }),
      game({ ...lost, turningPoint: { ply: 70, stage: 'endgame' } }),
      ...many(2, { ...lost, result: 'win' }),
    ]
    expect(insight(list)).toBe('You lose most after the book and in the middlegame: −0.5 a game each, and 2 of your 3 losses turned there.')
  })

  it('gains everywhere after the book', () => {
    expect(insight(many(6, { stages: { afterBook: { evalChange: 0.1 }, middlegame: { evalChange: 0.2 }, endgame: { evalChange: 0 } } }))).toBe(
      'You gain in every stage after the book.',
    )
  })
})

describe('stageRows', () => {
  it('per stage: games reached, accuracy weighed by moves, eval change a game, average length over every game, grades per 100 moves', () => {
    const long = { book: 8, middlegame: 20, endgame: 60, plies: 80 }
    const noEnd = { book: 10, middlegame: 30, endgame: 70, plies: 70 }
    const list = [
      ...many(4, { bounds: long, stages: { afterBook: { moves: 6, accuracy: 80, evalChange: -0.5, errors: 1 }, endgame: { moves: 10, accuracy: 70, evalChange: 1 } } }),
      game({ bounds: noEnd, stages: { afterBook: { moves: 10, accuracy: 60, evalChange: 0.5, blunders: 2, inaccuracies: 1 } } }),
    ]
    const rows = stageRows(list)
    expect(rows.map((r) => r.stage)).toEqual(['book', 'afterBook', 'middlegame', 'endgame'])
    const [book, after, middle, end] = rows
    expect(book).toMatchObject({ games: 5, enough: true, avgPlies: (8 * 4 + 10) / 5 })
    expect(after.games).toBe(5)
    expect(after.accuracy).toBeCloseTo((80 * 24 + 60 * 10) / 34)
    expect(after.evalChange).toBeCloseTo((-0.5 * 4 + 0.5) / 5)
    expect(after.avgPlies).toBeCloseTo((12 * 4 + 20) / 5)
    expect(after.per100).toEqual({ inaccuracies: (1 / 34) * 100, errors: (4 / 34) * 100, blunders: (2 / 34) * 100 })
    expect(middle).toMatchObject({ games: 5, enough: true, avgPlies: 40 })
    // The endgame: reached by 4 games, too few for numbers; its length still counts the game without one as 0.
    expect(end).toMatchObject({ games: 4, enough: false, accuracy: null, evalChange: null, per100: null, avgPlies: (20 * 4) / 5 })
  })

  it('the strip’s text: the eval change a game (Book: the move it lasts to) with the accuracy beside it, or “–” and the count when too few', () => {
    const list = many(5, { bounds: { book: 9, middlegame: 20, endgame: 70, plies: 70 }, stages: { afterBook: { evalChange: -0.36, moves: 5, accuracy: 91.6 } } })
    expect(stageRows(list).map(stageValue)).toEqual(['to move 5', '−0.4 a game', '0.0 a game', '–'])
    expect(stageRows(list).map(stageMeta)).toEqual(['– accuracy', '92% accuracy', '– accuracy', '0 games'])
    expect(stageRows([game()]).map(stageValue)).toEqual(['–', '–', '–', '–'])
    expect(stageRows([game()]).map(stageMeta)).toEqual(['1 game', '1 game', '1 game', '1 game'])
  })

  it('without games: nothing reached, no numbers', () => {
    expect(stageRows([])[1]).toMatchObject({ games: 0, enough: false, accuracy: null, avgPlies: 0 })
  })
})

describe('formatPawns', () => {
  it('signs and one decimal, with a true minus; zero is 0.0', () => {
    expect(formatPawns(0.34)).toBe('+0.3')
    expect(formatPawns(-0.36)).toBe('−0.4')
    expect(formatPawns(-0.04)).toBe('0.0')
    expect(formatPawns(0)).toBe('0.0')
  })
})

describe('foldDue (the page takes the queue’s new rows every 3 games or 10 s)', () => {
  it('folds at once when nothing shows yet or the queue stopped; else from 3 new rows, or 10 s after the first waiting one', () => {
    expect(foldDue({ waiting: 1, shown: 0, running: true, waitedMs: 0 })).toBe(true)
    expect(foldDue({ waiting: 1, shown: 4, running: false, waitedMs: 0 })).toBe(true)
    expect(foldDue({ waiting: 2, shown: 4, running: true, waitedMs: 9_999 })).toBe(false)
    expect(foldDue({ waiting: 3, shown: 4, running: true, waitedMs: 0 })).toBe(true)
    expect(foldDue({ waiting: 1, shown: 4, running: true, waitedMs: 10_000 })).toBe(true)
    expect(foldDue({ waiting: 0, shown: 4, running: false, waitedMs: 20_000 })).toBe(false)
  })
})

describe('labels', () => {
  it('names an opening with its side; Book and After book focus together', () => {
    expect(openingLabel('sicilian')).toBe('Sicilian Defense as Black')
    expect(openingLabel('italian')).toBe('Italian Game as White')
    expect(['book', 'afterBook', 'middlegame', 'endgame'].map((s) => focusOf(s as StageName))).toEqual(['opening', 'opening', 'middlegame', 'endgame'])
  })
})

describe('newerRows', () => {
  it('merges by game, the later analysis winning', () => {
    const at = (id: string, iso: string) => ({ ...game({ id }).row, analysed_at: iso })
    const a = { x: at('x', '2026-11-02T00:00:00Z'), y: at('y', '2026-11-01T00:00:00Z') }
    const b = { x: at('x', '2026-11-01T00:00:00Z'), y: at('y', '2026-11-03T00:00:00Z'), z: at('z', '2026-11-01T00:00:00Z') }
    const merged = newerRows(a, b)
    expect([merged.x, merged.y, merged.z]).toEqual([a.x, b.y, b.z])
  })
})
