import { describe, expect, it } from 'vitest'
import { evalPawns, moveAccuracy, cpWinningChances, winPercent } from './winning'

describe('winning chances', () => {
  it('turn centipawns into −1..1 by Lichess’s logistic curve', () => {
    expect(cpWinningChances(0)).toBe(0)
    expect(cpWinningChances(100)).toBeCloseTo(0.1820518, 6)
    expect(cpWinningChances(-100)).toBeCloseTo(-0.1820518, 6)
    expect(cpWinningChances(300)).toBeCloseTo(0.502251, 6)
    expect(cpWinningChances(-300)).toBeCloseTo(-0.502251, 6)
  })

  it('Win% is from the side asked for, cp clamped at ±1000 and a mate counted as ±1000', () => {
    expect(winPercent({ cp: 0 }, 'white')).toBe(50)
    expect(winPercent({ cp: 100 }, 'white')).toBeCloseTo(59.10259, 4)
    expect(winPercent({ cp: 100 }, 'black')).toBeCloseTo(40.89741, 4)
    expect(winPercent({ cp: 300 }, 'black')).toBeCloseTo(24.88745, 4)
    expect(winPercent({ cp: 1000 }, 'white')).toBeCloseTo(97.54474, 4)
    expect(winPercent({ cp: 2500 }, 'white')).toBeCloseTo(97.54474, 4)
    expect(winPercent({ mate: 3 }, 'white')).toBeCloseTo(97.54474, 4)
    expect(winPercent({ mate: -3 }, 'white')).toBeCloseTo(2.45526, 4)
    expect(winPercent({ mate: 3 }, 'black')).toBeCloseTo(2.45526, 4)
  })

  it('a finished game counts as a mate for the winner, a draw as level', () => {
    expect(winPercent({ result: '1-0' }, 'white')).toBeCloseTo(97.54474, 4)
    expect(winPercent({ result: '0-1' }, 'white')).toBeCloseTo(2.45526, 4)
    expect(winPercent({ result: '1/2-1/2' }, 'black')).toBe(50)
  })
})

describe('move accuracy', () => {
  it('follows Lichess’s fitted curve plus the uncertainty bonus', () => {
    expect(moveAccuracy(60, 55)).toBeCloseTo(80.8153, 3)
    expect(moveAccuracy(60, 50)).toBeCloseTo(64.5798, 3)
    expect(moveAccuracy(70, 50)).toBeCloseTo(41.0168, 3)
    expect(moveAccuracy(90, 50)).toBeCloseTo(15.909, 3)
    expect(moveAccuracy(90, 10)).toBeCloseTo(1.00017, 4)
  })

  it('is clamped to 0–100, and a move that does not lower Win% scores 100', () => {
    expect(moveAccuracy(50, 49.5)).toBeCloseTo(98.778, 3)
    expect(moveAccuracy(50, 49.99)).toBe(100) // the bonus would take it over 100
    expect(moveAccuracy(50, 50)).toBe(100)
    expect(moveAccuracy(40, 70)).toBe(100)
    expect(moveAccuracy(100, 0)).toBeGreaterThanOrEqual(0)
  })
})

describe('eval in pawns', () => {
  it('is from the side asked for, clamped at ±6 pawns, a mate as ±6', () => {
    expect(evalPawns({ cp: 150 }, 'white')).toBe(1.5)
    expect(evalPawns({ cp: 150 }, 'black')).toBe(-1.5)
    expect(evalPawns({ cp: 900 }, 'white')).toBe(6)
    expect(evalPawns({ cp: -900 }, 'white')).toBe(-6)
    expect(evalPawns({ mate: -2 }, 'white')).toBe(-6)
    expect(evalPawns({ mate: -2 }, 'black')).toBe(6)
    expect(evalPawns({ result: '0-1' }, 'black')).toBe(6)
    expect(evalPawns({ result: '1/2-1/2' }, 'white')).toBe(0)
  })
})
