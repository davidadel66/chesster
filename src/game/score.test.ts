import { describe, expect, it } from 'vitest'
import { lichessAnalysisUrl, lichessUrl, lossOf, oobFields, outcomeOf, replay, scoreMove, summarise, yourOobPlies } from './score'
import type { MoveScore } from './score'
import { parseBestMove, parseScore } from './uci'
import { DEFAULT_BOT_RATING } from '../rating/rating'
import { botRating, strengthFor, thinkingDelay } from './engine'

const ms = (loss: number, ply = 10): MoveScore => ({
  ply,
  uci: 'a2a3',
  san: 'a3',
  fenBefore: 'x',
  before: { cp: 0 },
  after: { cp: -loss },
  best: 'd2d4',
  loss,
})

describe('scoring', () => {
  it('loss is how far your score fell, never negative, capped at a mate’s worth', () => {
    expect(lossOf({ cp: 30 }, { cp: -70 }, 'white')).toBe(100)
    expect(lossOf({ cp: 30 }, { cp: 80 }, 'white')).toBe(0)
    expect(lossOf({ cp: -30 }, { cp: 70 }, 'black')).toBe(100)
    expect(lossOf({ cp: 0 }, { mate: -3 }, 'white')).toBe(1000)
    expect(lossOf({ mate: 2 }, { cp: 0 }, 'white')).toBe(1000)
  })

  it('your first eight moves past the book, by side', () => {
    expect(yourOobPlies(6, 'white', 30)).toEqual([6, 8, 10, 12, 14, 16, 18, 20])
    expect(yourOobPlies(6, 'black', 30)).toEqual([7, 9, 11, 13, 15, 17, 19, 21])
    expect(yourOobPlies(6, 'white', 9)).toEqual([6, 8])
    expect(yourOobPlies(5, 'black', 9)).toEqual([5, 7])
  })

  it('summarises the average loss, the blunders and the worst move', () => {
    expect(summarise([])).toEqual({ avgLoss: null, blunders: 0, worst: null, scored: 0 })
    const s = summarise([ms(10, 6), ms(250, 8), ms(40, 10), ms(200, 12)])
    expect(s.avgLoss).toBe(125)
    expect(s.blunders).toBe(2)
    expect(s.worst?.ply).toBe(8)
    expect(s.scored).toBe(4)
    expect(summarise([ms(0), ms(0)]).worst).toBeNull()
  })

  it('a move without an eval on either side of it is not scored (never as 0 cp)', () => {
    const move = { ply: 6, uci: 'a2a3', san: 'a3', fenBefore: 'x', best: 'd2d4' }
    expect(scoreMove({ ...move, before: { cp: 300 }, after: null }, 'white')).toBeNull()
    expect(scoreMove({ ...move, before: null, after: { cp: -300 } }, 'white')).toBeNull()
    expect(scoreMove({ ...move, before: { cp: 300 }, after: { cp: 0 } }, 'white')).toEqual({ ...move, before: { cp: 300 }, after: { cp: 0 }, loss: 300 })
  })

  it('a game with no scored move saves no accuracy; a scored one saves its loss and blunders', () => {
    expect(oobFields(summarise([]))).toEqual({})
    expect(oobFields(summarise([ms(250), ms(50)]))).toEqual({ oobLoss: 150, oobBlunders: 1 })
    expect(oobFields(summarise([ms(0)]))).toEqual({ oobLoss: 0, oobBlunders: 0 })
  })

  it('reads the result from your side, resigning being a loss', () => {
    const { fen: mated } = replay(['f2f3', 'e7e5', 'g2g4', 'd8h4']) // fool's mate: White is mated
    expect(outcomeOf(mated, 'white', false)).toBe('loss')
    expect(outcomeOf(mated, 'black', false)).toBe('win')
    expect(outcomeOf(replay(['e2e4']).fen, 'white', false)).toBeNull()
    expect(outcomeOf(replay(['e2e4']).fen, 'white', true)).toBe('loss')
    const stalemate = 'k7/8/1Q6/8/8/8/8/7K b - - 0 1'
    expect(outcomeOf(stalemate, 'white', false)).toBe('draw')
  })

  it('builds the Lichess link', () => {
    expect(lichessUrl('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'white')).toBe(
      'https://lichess.org/?fen=rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR_b_KQkq_-_0_1&color=white#ai',
    )
  })

  it('builds the Lichess analysis link: the position (spaces as _) and the side, nothing else', () => {
    const italian = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3'
    expect(lichessAnalysisUrl(italian, 'white')).toBe(
      'https://lichess.org/analysis/r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R_b_KQkq_-_3_3?color=white',
    )
    const sicilian = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2'
    expect(lichessAnalysisUrl(sicilian, 'black')).toBe(
      'https://lichess.org/analysis/rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR_w_KQkq_c6_0_2?color=black',
    )
  })
})

describe('UCI lines', () => {
  it('parses the best move, (none) being null', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4')
    expect(parseBestMove('bestmove (none)')).toBeNull()
    expect(parseBestMove('info depth 1')).toBeNull()
  })

  it('parses the last unbound score into White’s view', () => {
    const w = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    const b = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    const lines = ['info depth 10 score cp 30 lowerbound', 'info depth 11 score cp 25 pv e2e4', 'bestmove e2e4']
    expect(parseScore(lines, w)).toEqual({ cp: 25 })
    expect(parseScore(lines, b)).toEqual({ cp: -25 })
    expect(parseScore(['info depth 5 score mate 2', 'bestmove d1h5'], b)).toEqual({ mate: -2 })
    expect(parseScore(['bestmove (none)'], w)).toBeNull()
  })
})

describe('strength and delay', () => {
  it('plays Skill 0 under the 1320 floor (the default 1100 among them), else UCI_Elo at the rating capped at 3190, with an approximate label, and thinks 600–1500 ms', () => {
    const skill0 = { kind: 'skill', level: 0, label: 'about 1300' }
    expect(strengthFor(900)).toEqual(skill0)
    expect(strengthFor(DEFAULT_BOT_RATING)).toEqual(skill0)
    expect(strengthFor(1319)).toEqual(skill0)
    expect(strengthFor(1320)).toEqual({ kind: 'elo', elo: 1320, label: 'about 1320' })
    expect(strengthFor(1650)).toEqual({ kind: 'elo', elo: 1650, label: 'about 1650' })
    expect(strengthFor(3190)).toEqual({ kind: 'elo', elo: 3190, label: 'about 3190' })
    expect(strengthFor(3500)).toEqual({ kind: 'elo', elo: 3190, label: 'about 3190' })
    expect(botRating(strengthFor(DEFAULT_BOT_RATING))).toBe(1300)
    expect(botRating(strengthFor(1650))).toBe(1650)
    expect(botRating(strengthFor(3500))).toBe(3190)
    expect(thinkingDelay(() => 0)).toBe(600)
    expect(thinkingDelay(() => 0.999)).toBe(1499)
  })
})
