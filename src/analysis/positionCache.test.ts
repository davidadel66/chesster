import { describe, expect, it } from 'vitest'
import type { Analysis } from '../tree/types'
import { createPositionCache, positionKey } from './positionCache'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const A: Analysis = { ev: { cp: 30 }, best: 'e2e4' }
const B: Analysis = { ev: { cp: -20 }, best: 'c7c5' }

describe('positionKey', () => {
  it('is the engine and the position, without the move number (it never changes a search)', () => {
    expect(positionKey('sf19-lite/n100000', START)).toBe('sf19-lite/n100000 rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0')
    expect(positionKey('e', START.replace(/ 1$/, ' 12'))).toBe(positionKey('e', START))
  })

  it('keeps the side to move, castling, en passant and the fifty-move clock apart, and the engine', () => {
    const keys = [START, START.replace(' w ', ' b '), START.replace('KQkq', 'Kkq'), START.replace(' - 0', ' e3 0'), START.replace(' 0 1', ' 7 1')].map((f) => positionKey('e', f))
    expect(new Set(keys).size).toBe(5)
    expect(positionKey('e', START)).not.toBe(positionKey('f', START))
  })
})

describe('createPositionCache', () => {
  it('searches a position once and answers it again from the cache, counting hits and misses', async () => {
    const cache = createPositionCache('e')
    let searches = 0
    const search = async () => (searches++, A)
    expect(await cache.analyse(START, search)).toEqual(A)
    expect(await cache.analyse(START.replace(/ 1$/, ' 3'), search)).toEqual(A)
    expect(await cache.analyse(AFTER_E4, async () => (searches++, B))).toEqual(B)
    expect(searches).toBe(2)
    expect(cache.stats()).toEqual({ hits: 1, misses: 2 })
  })

  it('shares a search under way: a second worker waits for it instead of searching again', async () => {
    const cache = createPositionCache('e')
    let finish!: (a: Analysis) => void
    const first = cache.analyse(START, () => new Promise((r) => (finish = r)))
    let second = false
    const again = cache.analyse(START, async () => ((second = true), B))
    finish(A)
    expect(await first).toEqual(A)
    expect(await again).toEqual(A)
    expect(second).toBe(false)
  })

  it('a failed search is not kept: whoever waited on it searches for itself, and the next call searches again', async () => {
    const cache = createPositionCache('e')
    let fail!: (e: Error) => void
    const first = cache.analyse(START, () => new Promise((_, reject) => (fail = reject)))
    const waiting = cache.analyse(START, async () => B)
    fail(new Error('engine gone'))
    await expect(first).rejects.toThrow('engine gone')
    expect(await waiting).toEqual(B)
    expect(await cache.analyse(START, async () => A), 'the waiter’s own answer is kept').toEqual(B)
  })

  it('keeps at most `cap` positions, dropping the least recently used', async () => {
    const cache = createPositionCache('e', 2)
    const fens = ['8/8/8/8/8/8/8/K1k5 w - - 0 1', '8/8/8/8/8/8/8/K2k4 w - - 0 1', '8/8/8/8/8/8/8/K3k3 w - - 0 1']
    await cache.analyse(fens[0], async () => A)
    await cache.analyse(fens[1], async () => A)
    await cache.analyse(fens[0], async () => B) // a hit: fens[0] is now the most recent
    await cache.analyse(fens[2], async () => A) // drops fens[1]
    let searched = 0
    await cache.analyse(fens[0], async () => (searched++, B))
    await cache.analyse(fens[1], async () => (searched++, B))
    expect(searched).toBe(1)
  })
})
