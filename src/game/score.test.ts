import { describe, expect, it } from 'vitest'
import { lichessUrl, lossOf, outcomeOf, ratingFor, replay, summarise, yourOobPlies } from './score'
import type { MoveScore } from './score'
import { parseBestMove, parseScore } from './uci'
import { strengthFor, thinkingDelay } from './engine'
import { BANDS } from '../openings'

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
    expect(summarise([])).toEqual({ avgLoss: 0, blunders: 0, worst: null, scored: 0 })
    const s = summarise([ms(10, 6), ms(250, 8), ms(40, 10), ms(200, 12)])
    expect(s.avgLoss).toBe(125)
    expect(s.blunders).toBe(2)
    expect(s.worst?.ply).toBe(8)
    expect(s.scored).toBe(4)
    expect(summarise([ms(0), ms(0)]).worst).toBeNull()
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

  it('builds the Lichess link and a level’s representative rating', () => {
    expect(lichessUrl('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'white')).toBe(
      'https://lichess.org/?fen=rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR_b_KQkq_-_0_1&color=white#ai',
    )
    expect(BANDS.map((b) => ratingFor(b.id))).toEqual([1000, 1100, 1300, 1500, 1700, 2000])
    expect(BANDS.map((b) => ratingFor(b.id))).toEqual(BANDS.map((b) => b.botRating))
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
  it('maps each level’s bot rating to Skill 0 (the three lowest), 1500, 1700 or 2000 Elo with an approximate label, and thinks 600–1500 ms', () => {
    for (const id of ['u1000', '1000-1200', '1200-1400'] as const) {
      expect(strengthFor(ratingFor(id)), id).toEqual({ kind: 'skill', level: 0, label: 'about 1300' })
    }
    expect(strengthFor(ratingFor('1400-1600'))).toEqual({ kind: 'elo', elo: 1500, label: 'about 1500' })
    expect(strengthFor(ratingFor('1600-1800'))).toEqual({ kind: 'elo', elo: 1700, label: 'about 1700' })
    expect(strengthFor(ratingFor('1800plus'))).toEqual({ kind: 'elo', elo: 2000, label: 'about 2000' })
    expect(thinkingDelay(() => 0)).toBe(600)
    expect(thinkingDelay(() => 0.999)).toBe(1499)
  })

  it('plays Skill 0 below the engine’s UCI_Elo floor (1320) and that Elo from it up', () => {
    expect(strengthFor(1000)).toEqual({ kind: 'skill', level: 0, label: 'about 1300' })
    expect(strengthFor(1319)).toEqual({ kind: 'skill', level: 0, label: 'about 1300' })
    expect(strengthFor(1320)).toEqual({ kind: 'elo', elo: 1320, label: 'about 1320' })
    expect(strengthFor(1700)).toEqual({ kind: 'elo', elo: 1700, label: 'about 1700' })
  })
})
