import { describe, expect, it } from 'vitest'
import type { GameSummary } from '../progress/progress'
import { LICHESS_GAMES } from './__fixtures__/lichessGames'
import type { AnalysedGame } from './aggregate'
import { analysisRow } from './queue'
import { sanToUci } from '../games/lichess'
import { winPercent } from './winning'
import { MARKED, drillMove, gameDate, gameDrill, gameRow, gameUrl, moveSentence, openPly, stepDot, waitingRow } from './oneGame'
import { stageOf } from './stages'
import type { Grade } from './grades'

/** https://lichess.org/HqjDTU4A, analysed with Lichess's own evals and better moves, played from `side`. */
function lichessGame(side: GameSummary['side'], result: GameSummary['result'], book = 8): AnalysedGame {
  const fixture = LICHESS_GAMES[0]
  const moves = sanToUci(fixture.san.split(' '))
  const game = {
    source: 'lichess',
    playedAt: Date.UTC(2026, 10, 1),
    openingId: 'queens-gambit',
    side,
    result,
    inBookPlies: book,
    leftFirst: 'you',
    atKey: null,
    atPly: null,
    playedSan: null,
    taughtSan: null,
    nodeId: null,
    needed: [],
    moves,
    speed: 'blitz',
    clock: '180+2',
    ratings: { white: 1500, black: 1520 },
  } as GameSummary
  const best = [...moves.map((uci, i) => fixture.advice[i + 1]?.best ?? uci), null]
  const row = analysisRow(fixture.id, game, [{ cp: 15 }, ...fixture.evals], best, 0)
  return { id: fixture.id, game, row }
}

describe('gameRow', () => {
  const black = lichessGame('black', 'loss')

  it('names the game: date, site, speed, opening and side, result, your accuracy', () => {
    const r = gameRow(black)
    expect(r).toMatchObject({ id: 'HqjDTU4A', site: 'lichess', speed: 'blitz', openingId: 'queens-gambit', side: 'black', result: 'loss' })
    expect(r.accuracy).toBe(black.row.summary.accuracy.black)
  })

  it('splits its bar by each stage’s share of the plies, leaving out the empty ones', () => {
    // Stages: book 8, after book 8–24, middlegame 24–74, endgame 74–91.
    expect(gameRow(black).stages).toEqual([
      { stage: 'book', share: 8 / 91 },
      { stage: 'afterBook', share: 16 / 91 },
      { stage: 'middlegame', share: 50 / 91 },
      { stage: 'endgame', share: 17 / 91 },
    ])
    const shortGame = lichessGame('black', 'loss', 30)
    expect(gameRow(shortGame).stages.map((s) => s.stage), 'a book past the middlegame’s start: no After book').toEqual(['book', 'middlegame', 'endgame'])
  })

  it('labels the turning point by its move and stage, none in a game you won', () => {
    const tp = black.row.summary.turningPoint!
    expect(tp).not.toBeNull()
    const label = gameRow(black).turningPoint
    expect(label).toMatch(/^\d+…\S+ · (After book|Middlegame|Endgame)$/)
    expect(label).toContain(gameDrill(black).moves[tp.ply].san)
    expect(gameRow(lichessGame('black', 'win')).turningPoint).toBeNull()
  })
})

describe('waitingRow', () => {
  it('is the game’s own facts with nothing of an analysis: no accuracy, no stages, no turning point', () => {
    const g = lichessGame('black', 'loss')
    const analysed = gameRow(g)
    expect(waitingRow(g)).toEqual({ ...analysed, accuracy: null, stages: [], turningPoint: null })
  })
})

describe('gameDrill', () => {
  const white = lichessGame('white', 'win')
  const d = gameDrill(white)

  it('has your winning chances at every position', () => {
    expect(d.points).toHaveLength(92)
    expect(d.points[0]).toBeCloseTo(winPercent({ cp: 15 }, 'white'))
    const black = gameDrill(lichessGame('black', 'win'))
    expect(black.points[5] + d.points[5]).toBeCloseTo(100)
  })

  it('bands the stages, with the book exit where the book ends', () => {
    expect(d.bands).toEqual([
      { stage: 'book', start: 0, end: 8 },
      { stage: 'afterBook', start: 8, end: 24 },
      { stage: 'middlegame', start: 24, end: 74 },
      { stage: 'endgame', start: 74, end: 91 },
    ])
    expect(d.bookExit).toBe(8)
    const inBook = gameDrill(lichessGame('white', 'win', 91))
    expect(inBook.bookExit, 'never left the book').toBeNull()
    expect(inBook.bands).toEqual([{ stage: 'book', start: 0, end: 91 }])
  })

  it('dots your inaccuracies, errors and blunders only, in order, with the move, the best move and the winning chances', () => {
    const graded = white.row.grades.flatMap((g, ply) => (ply % 2 === 0 && (g === 'inaccuracy' || g === 'error' || g === 'blunder') ? [ply] : []))
    expect(graded.length).toBeGreaterThan(0)
    expect(d.dots.map((m) => m.ply)).toEqual(graded)
    const nd2 = d.dots.find((m) => m.ply === 54)! // 28.Nd2, a blunder
    expect(nd2).toMatchObject({ ply: 54, moveNumber: 28, grade: 'blunder', san: 'Nd2', stage: 'middlegame', uci: white.game.moves![54] })
    expect(nd2.bestSan).not.toBeNull()
    expect(nd2.bestSan).not.toBe('Nd2')
    expect(nd2.before).toBeCloseTo(winPercent(white.row.evals[54], 'white'))
    expect(nd2.after).toBeCloseTo(winPercent(white.row.evals[55], 'white'))
    expect(nd2.label).toBe('28.Nd2')
  })

  it('has the stage accuracies, null for a stage without your moves', () => {
    expect(d.stageAccuracy.middlegame).toBe(white.row.summary.stages.middlegame.accuracy)
    expect(gameDrill(lichessGame('white', 'win', 91)).stageAccuracy.afterBook).toBeNull()
  })
})

describe('drillMove', () => {
  it('is one move of the drill, replayed only as far as it', () => {
    for (const g of [lichessGame('white', 'loss'), lichessGame('black', 'win')]) {
      const { moves } = gameDrill(g)
      for (const ply of [0, 1, 8, 9, 23, moves.length - 1]) expect(drillMove(g, ply)).toEqual(moves[ply])
    }
  })
})

describe('openPly and stepDot', () => {
  const game = lichessGame('white', 'win')
  const white = gameDrill(game)
  const plies = white.dots.map((m) => m.ply)
  /** The game with your marked moves in some stages graded good instead. */
  const without = (stages: string[]): AnalysedGame => ({
    ...game,
    row: { ...game.row, grades: game.row.grades.map((g, ply): Grade => (stages.includes(stageOf(game.row.stages, ply)) && (MARKED as readonly Grade[]).includes(g) ? 'good' : g)) },
  })

  it('opens at your first graded move in the focused stage, else the first at all, else none', () => {
    const middle = white.dots.find((m) => m.stage === 'middlegame')!.ply
    expect(openPly(game, 'middlegame')).toBe(middle)
    const opening = white.dots.find((m) => m.stage === 'book' || m.stage === 'afterBook')
    expect(openPly(game, 'opening')).toBe(opening ? opening.ply : plies[0])
    expect(openPly(without(['endgame']), 'endgame')).toBe(plies[0])
    expect(openPly(without(['book', 'afterBook', 'middlegame', 'endgame']), 'opening')).toBeNull()
  })

  it('steps to the next and previous graded move, stopping at the ends', () => {
    expect(stepDot(white.dots, plies[0], 1)).toBe(plies[1])
    expect(stepDot(white.dots, plies[1], -1)).toBe(plies[0])
    expect(stepDot(white.dots, plies[0], -1)).toBeNull()
    expect(stepDot(white.dots, plies.at(-1)!, 1)).toBeNull()
    expect(stepDot(white.dots, plies[0] + 1, -1), 'from a move without a dot').toBe(plies[0])
    expect(stepDot(white.dots, null, 1)).toBe(plies[0])
  })
})

describe('gameUrl', () => {
  it('links Lichess by id and Chess.com by its number; bot games have none', () => {
    const game = (source: GameSummary['source']) => ({ source }) as GameSummary
    expect(gameUrl('HqjDTU4A', game('lichess'))).toBe('https://lichess.org/HqjDTU4A')
    expect(gameUrl('chesscom-123456', game('chesscom'))).toBe('https://www.chess.com/game/live/123456')
    expect(gameUrl('bot-1', game('bot'))).toBeNull()
  })
})

describe('gameDate', () => {
  it('reads "8 Nov", with the year when it isn’t this one', () => {
    const now = new Date(2026, 10, 10).getTime()
    expect(gameDate(new Date(2026, 10, 8, 15).getTime(), now)).toBe('8 Nov')
    expect(gameDate(new Date(2025, 11, 30).getTime(), now)).toBe('30 Dec 2025')
  })
})

describe('moveSentence', () => {
  it('says the stage, the move number, what you played against the best and the winning chances', () => {
    const d = gameDrill(lichessGame('white', 'win'))
    const nd2 = d.dots.find((m) => m.ply === 54)!
    expect(moveSentence(nd2)).toBe(`Middlegame, move 28. You played Nd2 · best was ${nd2.bestSan} · winning chances ${Math.round(nd2.before)}% → ${Math.round(nd2.after)}%`)
    expect(moveSentence({ ...nd2, bestSan: 'Nd2' })).toBe(`Middlegame, move 28. You played Nd2 · winning chances ${Math.round(nd2.before)}% → ${Math.round(nd2.after)}%`)
    const reply = d.moves[55]
    expect(reply.yours).toBe(false)
    expect(moveSentence(reply)).toMatch(/^Middlegame, move 28\. They played /)
  })
})
