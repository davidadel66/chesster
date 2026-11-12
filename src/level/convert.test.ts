import { describe, expect, it } from 'vitest'
import { CONVERSION_VERSION, toLichessScale } from './convert'

describe('toLichessScale', () => {
  it('converts Chess.com rapid by 0.74 · r + 690, rounded', () => {
    expect(toLichessScale('chesscom', 'rapid', 400)).toBe(986)
    expect(toLichessScale('chesscom', 'rapid', 800)).toBe(1282)
    expect(toLichessScale('chesscom', 'rapid', 1100)).toBe(1504)
    expect(toLichessScale('chesscom', 'rapid', 1500)).toBe(1800)
    expect(toLichessScale('chesscom', 'rapid', 2000)).toBe(2170)
  })

  it('converts Chess.com blitz by 0.66 · r + 765, rounded', () => {
    expect(toLichessScale('chesscom', 'blitz', 400)).toBe(1029)
    expect(toLichessScale('chesscom', 'blitz', 692)).toBe(1222) // 1221.72
    expect(toLichessScale('chesscom', 'blitz', 800)).toBe(1293)
    expect(toLichessScale('chesscom', 'blitz', 1100)).toBe(1491)
    expect(toLichessScale('chesscom', 'blitz', 1500)).toBe(1755)
    expect(toLichessScale('chesscom', 'blitz', 2000)).toBe(2085)
  })

  it('converts Chess.com daily and classical as rapid', () => {
    for (const r of [400, 800, 1100, 1500, 2000]) {
      expect(toLichessScale('chesscom', 'daily', r)).toBe(toLichessScale('chesscom', 'rapid', r))
      expect(toLichessScale('chesscom', 'classical', r)).toBe(toLichessScale('chesscom', 'rapid', r))
    }
  })

  it('passes Lichess ratings through', () => {
    for (const speed of ['blitz', 'rapid', 'classical', 'daily'] as const) {
      expect(toLichessScale('lichess', speed, 1100)).toBe(1100)
      expect(toLichessScale('lichess', speed, 1987)).toBe(1987)
    }
  })

  it('gives none for bullet, on either site', () => {
    expect(toLichessScale('chesscom', 'bullet', 1100)).toBeNull()
    expect(toLichessScale('lichess', 'bullet', 1100)).toBeNull()
  })

  it('is versioned', () => {
    expect(CONVERSION_VERSION).toBe('chessgoals-2026-07')
  })
})
