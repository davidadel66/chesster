import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { sanToUci } from '../games/lichess'
import type { GameSummary, LeftFirst } from '../progress/progress'
import { moveKey } from '../tree/annotations'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import type { AnalysedGame } from './aggregate'
import { headline } from './aggregate'
import { afterBookCurve, badMoves, bookExits, dumbbell, habitAndMore, habitHeading, hotspotMeta, hotspotTitle, hotspots, openingRows } from './book'
import type { Grade } from './grades'
import type { AnalysisRow } from './queue'
import type { StageBounds } from './stages'
import { moveAccuracy, winPercent } from './winning'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 10, 10)
// Real moves: 1.d4 Nf6 2.c4 b6 3.Nc3 Bb7 4.Nf3 g6 5.d5 Bg7 6.e4 d6 … (as White) and 1.e4 Nf6 2.e5 Nd5 … (as Black).
const D4 = sanToUci(LICHESS_GAMES[0].san.split(' ')).slice(0, 40)
const E4 = sanToUci(LICHESS_GAMES[1].san.split(' ')).slice(0, 40)

interface Spec {
  id: string
  moves?: string[]
  side?: GameSummary['side']
  openingId?: string
  daysAgo?: number
  result?: GameSummary['result']
  book?: number
  bounds?: Partial<StageBounds>
  leftFirst?: LeftFirst
  nodeId?: string | null
  /** White's view, in cp, at the given positions (0 elsewhere). */
  cp?: Record<number, number>
  /** Grades at the given plies ('good' elsewhere). */
  grades?: Record<number, Grade>
  accuracyAfterBook?: number | null
  afterBookMoves?: number
}

/** One analysed game, its row built by hand: the aggregations read the evals, grades and bounds as given. */
function game(spec: Spec): AnalysedGame {
  const moves = spec.moves ?? D4
  const plies = moves.length
  const book = spec.book ?? 8
  const bounds: StageBounds = { book, middlegame: 24, endgame: plies, plies, ...spec.bounds }
  const summary = {
    source: 'lichess',
    playedAt: NOW - (spec.daysAgo ?? 1) * DAY,
    openingId: spec.openingId ?? 'queens-gambit',
    side: spec.side ?? 'white',
    result: spec.result ?? 'win',
    inBookPlies: book,
    leftFirst: spec.leftFirst ?? 'you',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: spec.nodeId === undefined ? `node-${spec.id}` : spec.nodeId,
    needed: [],
    moves,
  } as GameSummary
  const zero = { moves: 0, accuracy: null, evalChange: 0, inaccuracies: 0, errors: 0, blunders: 0 }
  const row = {
    id: spec.id,
    engine: 'sf19-lite/n100000',
    version: 1,
    analysed_at: new Date(NOW).toISOString(),
    evals: Array.from({ length: plies + 1 }, (_, i) => ({ cp: spec.cp?.[i] ?? 0 })),
    best: [...moves.map((_, i) => (i === 8 ? 'e2e4' : moves[i])), null],
    grades: moves.map((_, i) => spec.grades?.[i] ?? 'good'),
    stages: bounds,
    summary: {
      stages: { book: zero, afterBook: { ...zero, moves: spec.afterBookMoves ?? 8 }, middlegame: zero, endgame: zero },
      accuracy: { white: 80, black: 80 },
      accuracyAfterBook: spec.accuracyAfterBook === undefined ? 80 : spec.accuracyAfterBook,
      turningPoint: null,
    },
  } as AnalysisRow
  return { id: spec.id, game: summary, row }
}

/** The FEN before `ply` of a move list. */
function fenAt(moves: string[], ply: number): string {
  const chess = new Chess()
  for (const uci of moves.slice(0, ply)) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  return chess.fen()
}

describe('openingRows', () => {
  it('per opening: games, score, book depth in moves, the share you left first, the evals after the book and at the middlegame (yours, clamped), accuracy after book; most games first', () => {
    const list = [
      game({ id: 'a', result: 'win', book: 8, leftFirst: 'you', cp: { 9: 50, 24: -100 }, accuracyAfterBook: 90, afterBookMoves: 10 }),
      game({ id: 'b', result: 'loss', book: 10, leftFirst: 'opponent', cp: { 11: 30, 24: 900 }, accuracyAfterBook: 60, afterBookMoves: 30 }),
      game({ id: 'c', result: 'draw', book: 6, leftFirst: 'line-ended', cp: { 6: -20, 7: 500, 24: 0 } }), // nobody left: the book's last position
      game({ id: 's', moves: E4, side: 'black', openingId: 'kings-pawn', book: 6, cp: { 7: -100, 24: 300 } }),
    ]
    const [qg, kp] = openingRows(list)
    expect(qg).toMatchObject({ openingId: 'queens-gambit', side: 'white', games: 3 })
    const h = headline(list.slice(0, 3))
    expect(qg.score).toBeCloseTo(h.score!)
    expect(qg.accuracyAfterBook).toBeCloseTo(h.accuracyAfterBook!)
    expect(qg.bookMoves).toBeCloseTo((8 + 10 + 6) / 3 / 2)
    expect(qg.youLeft).toBeCloseTo(100 / 3)
    expect(qg.exitEval).toBeCloseTo((0.5 + 0.3 - 0.2) / 3) // after the move that left the book; the line's end when it ended
    expect(qg.middlegameEval).toBeCloseTo((-1 + 6 + 0) / 3) // clamped to ±6
    expect(kp).toMatchObject({ openingId: 'kings-pawn', side: 'black', games: 1, exitEval: 1, middlegameEval: -3 }) // Black's view
  })

  it('a middlegame that starts as the book ends: its eval is never before the one just after the book', () => {
    const g = game({ id: 'm', book: 8, bounds: { middlegame: 8 }, cp: { 8: -300, 9: 100 } })
    expect(openingRows([g])[0]).toMatchObject({ exitEval: 1, middlegameEval: 1 })
  })

  it('a game that never left the book: its exit eval is the last position', () => {
    const g = game({ id: 'x', moves: D4.slice(0, 8), book: 8, bounds: { middlegame: 8, endgame: 8 }, cp: { 8: 120 } })
    expect(openingRows([g])[0]).toMatchObject({ exitEval: 1.2, middlegameEval: 1.2 })
  })
})

describe('hotspots', () => {
  const cost = (pawns: number) => ({ 8: 0, 9: -pawns * 100 }) // White's move at ply 8 (5.d5) loses `pawns`
  const list = [
    game({ id: 'new', daysAgo: 1, grades: { 8: 'inaccuracy' }, cp: cost(0.6) }),
    game({ id: 'mid', daysAgo: 5, grades: { 8: 'error' }, cp: cost(1.0) }),
    game({ id: 'old', daysAgo: 9, grades: { 8: 'inaccuracy', 10: 'blunder' }, cp: { ...cost(0.5), 11: -150 } }),
    // Another move in the same position: its own group.
    game({ id: 'other', daysAgo: 3, moves: [...D4.slice(0, 8), 'e2e4'], grades: { 8: 'inaccuracy' }, cp: cost(0.7) }),
    // In the book, a good move, an opponent's move: never a hotspot.
    game({ id: 'quiet', daysAgo: 2, grades: { 4: 'blunder', 9: 'blunder', 12: 'good' }, cp: { 5: -500, 10: -500 } }),
  ]

  it('groups your After-book moves graded inaccuracy or worse by position + move, newest game first, ranked by count × mean cost', () => {
    const spots = hotspots(list)
    expect(spots.map((h) => [h.key, h.count, h.games])).toEqual([
      [moveKey(fenAt(D4, 8), D4[8]), 3, ['new', 'mid', 'old']], // 3 × 0.7 = 2.1
      [moveKey(fenAt(D4, 10), D4[10]), 1, ['old']], // 1 × 1.5
      [moveKey(fenAt(D4, 8), 'e2e4'), 1, ['other']], // 1 × 0.7
    ])
  })

  it('carries what the card shows: the move number, the move played and the best, the mean cost, the newest game’s ply and its book exit', () => {
    const [top] = hotspots(list)
    expect(top).toMatchObject({ openingId: 'queens-gambit', game: 'new', ply: 8, moveNumber: 5, san: 'd5', bestSan: 'e4', exit: { node: 'node-new' } })
    expect(top.cost).toBeCloseTo((0.6 + 1.0 + 0.5) / 3)
  })

  it('the book exit comes from the newest game that has one; none when no game has', () => {
    const noNode = hotspots([game({ id: 'p', nodeId: null, grades: { 8: 'error' }, cp: cost(1) }), game({ id: 'q', daysAgo: 4, grades: { 8: 'error' }, cp: cost(1) })])
    expect(noNode[0].exit).toEqual({ node: 'node-q' })
    expect(hotspots([game({ id: 'r', nodeId: null, grades: { 8: 'error' }, cp: cost(1) })])[0].exit).toBeNull()
  })

  const many = [
    ...list,
    ...[12, 14, 16].map((ply, i) => game({ id: `m${i}`, grades: { [ply]: 'blunder' }, cp: { [ply + 1]: -(i + 2) * 100 } })),
  ]

  it('the costliest habit is the top group seen in 2 games or more; “More hotspots” the next three of the rest', () => {
    const ranked = hotspots(many)
    const { habit, more } = habitAndMore(ranked)
    expect(habit?.games).toEqual(['new', 'mid', 'old'])
    expect(habitHeading(habit!)).toBe('Your costliest habit')
    expect(more).toEqual(ranked.filter((h) => h !== habit).slice(0, 3))
  })

  it('with no group seen twice the card is the costliest slip, the top-ranked one, and “More hotspots” the three after it', () => {
    const ranked = hotspots(many.filter((g) => g.id !== 'new' && g.id !== 'mid'))
    expect(ranked.length).toBeGreaterThan(4)
    expect(ranked.every((h) => h.count === 1)).toBe(true)
    const { habit, more } = habitAndMore(ranked)
    expect(habit).toBe(ranked[0])
    expect(habitHeading(habit!)).toBe('Your costliest slip')
    expect(more).toEqual(ranked.slice(1, 4))
    expect(habitAndMore(hotspots([list[3]]))).toEqual({ habit: hotspots([list[3]])[0], more: [] })
  })

  it('no hotspots: no card and nothing more', () => {
    expect(habitAndMore([])).toEqual({ habit: null, more: [] })
  })
})

describe('badMoves', () => {
  const g = game({ id: 'g', grades: { 4: 'blunder', 8: 'inaccuracy', 9: 'blunder', 10: 'blunder', 30: 'error' }, cp: { 9: -60, 11: -150 } })

  it('replays a game for your After-book moves graded inaccuracy or worse: the position, the move, its cost and the best there', () => {
    expect(badMoves(g)).toEqual([
      { ply: 8, key: moveKey(fenAt(D4, 8), D4[8]), cost: 0.6, san: 'd5', bestSan: 'e4' },
      { ply: 10, key: moveKey(fenAt(D4, 10), D4[10]), cost: 1.5, san: 'e4', bestSan: 'e4' },
    ])
  })

  it('keeps the replay by the game and its analysis row, so asking again replays nothing; a new row or game is replayed', () => {
    expect(badMoves(g)).toBe(badMoves(g))
    expect(badMoves({ ...g })).toBe(badMoves(g)) // the same game and row, joined again
    const regraded = { ...g, row: { ...g.row, grades: g.row.grades.map((grade, ply) => (ply === 10 ? 'good' : grade)) } }
    expect(badMoves(regraded).map((m) => m.ply)).toEqual([8])
    const rematched = { ...g, game: { ...g.game, side: 'black' as const } }
    expect(badMoves(rematched).map((m) => m.ply)).toEqual([9])
    expect(badMoves(g).map((m) => m.ply)).toEqual([8, 10])
  })

  it('hotspots read the same from kept replays as from fresh ones', () => {
    const list = [g, game({ id: 'h', daysAgo: 3, grades: { 8: 'error' }, cp: { 9: -100 } })]
    const first = hotspots(list)
    expect(hotspots(list)).toEqual(first)
    expect(hotspots(list.map((x) => ({ ...x, game: { ...x.game }, row: { ...x.row } })))).toEqual(first)
  })
})

describe('the hotspot’s words', () => {
  it('“Move 5: you play d5 instead of e4”, then how often and the cost each time', () => {
    const [top, , other] = hotspots([
      game({ id: 'a', grades: { 8: 'error', 10: 'blunder' }, cp: { 9: -100, 11: -100 } }),
      game({ id: 'b', grades: { 8: 'error' }, cp: { 9: -60 } }),
      game({ id: 'c', moves: [...D4.slice(0, 8), 'e2e4'], grades: { 8: 'inaccuracy' }, cp: { 9: -40 } }),
    ])
    expect(hotspotTitle(top)).toBe('Move 5: you play d5 instead of e4')
    expect(hotspotMeta(top, 5)).toBe('2 of 5 games · −0.8 on average')
    expect(hotspotTitle(other)).toBe('Move 5: you play e4') // the engine's move too
    expect(hotspotMeta(other, 5)).toBe('1 of 5 games · −0.4')
    expect(hotspotMeta(other, 1)).toBe('1 of 1 game · −0.4')
  })
})

describe('bookExits', () => {
  it('per move the book ended (1–12, the last 12 and later): the games you left, the opponent left, or whose line ended', () => {
    const bins = bookExits([
      game({ id: 'a', book: 8, leftFirst: 'you' }),
      game({ id: 'b', book: 9, leftFirst: 'opponent' }),
      game({ id: 'c', book: 8, leftFirst: 'line-ended' }),
      game({ id: 'd', book: 0, leftFirst: 'you' }),
      game({ id: 'e', book: 30, leftFirst: 'opponent' }),
    ])
    expect(bins).toHaveLength(12)
    expect(bins[0]).toEqual({ move: 1, you: 1, opponent: 0, lineEnded: 0 })
    expect(bins[4]).toEqual({ move: 5, you: 1, opponent: 1, lineEnded: 1 })
    expect(bins[11]).toEqual({ move: 12, you: 0, opponent: 1, lineEnded: 0 })
  })
})

describe('afterBookCurve', () => {
  const dropAt = (ply: number, cp: number) => ({ [ply + 1]: cp })
  it('per opening, the mean accuracy of your k-th move after the book (k = 1..8); a point with fewer than 3 games is left out', () => {
    const qg = [
      game({ id: 'a', cp: dropAt(8, -150) }), // your 1st move after the book loses 1.5
      game({ id: 'b' }),
      game({ id: 'c', moves: D4.slice(0, 20) }), // your moves at 8 … 18: six of them
    ]
    const kp = [game({ id: 'k1', moves: E4, side: 'black', openingId: 'kings-pawn', book: 6 }), game({ id: 'k2', moves: E4, side: 'black', openingId: 'kings-pawn', book: 6 })]
    const series = afterBookCurve([...qg, ...kp])
    expect(series.map((s) => s.openingId)).toEqual(['queens-gambit'])
    const [s] = series
    const first = moveAccuracy(winPercent({ cp: 0 }, 'white'), winPercent({ cp: -150 }, 'white'))
    expect(s.points[0]).toBeCloseTo((first + 100 + 100) / 3)
    expect(s.points.slice(1, 6)).toEqual([100, 100, 100, 100, 100])
    expect(s.points.slice(6)).toEqual([null, null]) // only two games have a 7th and 8th move after the book
  })
})

describe('dumbbell', () => {
  it('per opening with 3 games or more: the mean eval just after the book and at the middlegame’s start; worse when lower at one decimal', () => {
    const list = [
      ...['a', 'b', 'c'].map((id, i) => game({ id, cp: { 9: 100 * i, 24: -100 } })),
      game({ id: 'k1', moves: E4, side: 'black', openingId: 'kings-pawn', book: 6 }),
    ]
    const rows = openingRows(list)
    expect(dumbbell(rows)).toEqual([{ ...rows[0], worse: true }])
    expect(rows[0]).toMatchObject({ openingId: 'queens-gambit', games: 3, exitEval: 1, middlegameEval: -1 })
    const level = openingRows(['x', 'y', 'z'].map((id) => game({ id, cp: { 9: 104, 24: 96 } })))
    expect(dumbbell(level)[0].worse).toBe(false) // +1.0 → +1.0: not worse
  })
})
