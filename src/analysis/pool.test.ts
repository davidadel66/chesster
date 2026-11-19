import { describe, expect, it } from 'vitest'
import { combineOutcomes, createWorkQueue, poolSize, runPool } from './pool'
import type { LaneOutcome } from './pool'

describe('poolSize', () => {
  it('leaves one core free and runs at most four workers', () => {
    expect(poolSize(1)).toBe(1)
    expect(poolSize(2)).toBe(1)
    expect(poolSize(4)).toBe(3)
    expect(poolSize(5)).toBe(4)
    expect(poolSize(12)).toBe(4)
  })

  it('runs one worker when the browser does not say how many cores it has', () => {
    expect(poolSize(undefined)).toBe(1)
    expect(poolSize(0)).toBe(1)
    expect(poolSize(Number.NaN)).toBe(1)
  })
})

describe('createWorkQueue', () => {
  it('hands the games out in order, each once', () => {
    const q = createWorkQueue(['g1', 'g2', 'g3'])
    expect([q.take(), q.take(), q.take(), q.take()]).toEqual(['g1', 'g2', 'g3', undefined])
  })

  it('takes a game put back before the rest', () => {
    const q = createWorkQueue(['g1', 'g2', 'g3'])
    const first = q.take()!
    q.take()
    q.putBack(first)
    expect([q.take(), q.take(), q.take()]).toEqual(['g1', 'g3', undefined])
  })

  it('drains the games still waiting', () => {
    const q = createWorkQueue(['g1', 'g2', 'g3'])
    q.take()
    expect(q.drain()).toEqual(['g2', 'g3'])
    expect(q.take()).toBeUndefined()
  })
})

/** A promise with its resolver, to step lanes by hand. */
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

describe('createWorkQueue: games arriving and leaving', () => {
  it('puts added games among the waiting ones in the order given for them all (newest first)', () => {
    const q = createWorkQueue(['g5', 'g3', 'g1'])
    q.take()
    q.add(['g6', 'g2'], ['g6', 'g5', 'g4', 'g3', 'g2', 'g1'])
    expect(q.size).toBe(4)
    expect(q.drain()).toEqual(['g6', 'g3', 'g2', 'g1'])
  })

  it('never holds a game twice; a waiting game the order leaves out stays first in line (one put back)', () => {
    const q = createWorkQueue(['g3', 'g2', 'g1'])
    q.putBack('gx')
    q.add(['g4', 'g2', 'g4'], ['g4', 'g3', 'g2', 'g1'])
    expect(q.drain()).toEqual(['gx', 'g4', 'g3', 'g2', 'g1'])
  })

  it('removes waiting games; one not waiting is no matter', () => {
    const q = createWorkQueue(['g3', 'g2', 'g1'])
    q.remove(['g2', 'gone'])
    expect(q.size).toBe(2)
    expect(q.drain()).toEqual(['g3', 'g1'])
  })
})

describe('runPool', () => {
  /** Lanes stepped by hand: each takes games off the queue until none waits, holding each until its gate opens. */
  function stepped(ids: string[], end: (lane: number) => LaneOutcome = () => 'finished') {
    const queue = createWorkQueue(ids)
    const started: string[] = []
    const gates: Record<string, ReturnType<typeof deferred>> = {}
    let lanes = 0
    const lane = async (): Promise<LaneOutcome> => {
      const n = lanes++
      for (let id = queue.take(); id !== undefined; id = queue.take()) {
        started.push(`${n}:${id}`)
        gates[id] = deferred()
        await gates[id].promise
      }
      return end(n)
    }
    const tick = () => new Promise((r) => setTimeout(r, 0))
    return { queue, started, gates, lane, tick, lanes: () => lanes }
  }

  it('runs up to `size` lanes at once over one queue, newest first, each game once', async () => {
    const t = stepped(['g5', 'g4', 'g3', 'g2', 'g1'])
    const pool = runPool(3, t.queue, t.lane)
    expect(t.started).toEqual(['0:g5', '1:g4', '2:g3'])
    t.gates.g4.resolve()
    await t.tick()
    expect(t.started.at(-1), 'the free lane takes the next newest').toBe('1:g2')
    for (const id of ['g5', 'g3', 'g2']) t.gates[id].resolve()
    await t.tick()
    t.gates.g1.resolve()
    expect(await pool.done).toEqual(['finished', 'finished', 'finished'])
    expect(pool.ended).toBe(true)
    expect(t.started.map((s) => s.split(':')[1]).sort()).toEqual(['g1', 'g2', 'g3', 'g4', 'g5'])
  })

  it('starts a lane a waiting game, no more; with none it has ended at once', async () => {
    const t = stepped(['g2', 'g1'])
    const pool = runPool(4, t.queue, t.lane)
    expect(t.lanes()).toBe(2)
    t.gates.g2.resolve()
    t.gates.g1.resolve()
    expect(await pool.done).toEqual(['finished', 'finished'])

    const none = runPool(4, createWorkQueue([]), t.lane)
    expect(none.ended).toBe(true)
    expect(await none.done).toEqual([])
  })

  it('topUp starts lanes for games added while it runs, up to `size`; the lanes at work finish their games', async () => {
    const t = stepped(['g1'])
    const pool = runPool(3, t.queue, t.lane)
    expect(t.started).toEqual(['0:g1'])
    t.queue.add(['g5', 'g4', 'g3', 'g2'], ['g5', 'g4', 'g3', 'g2'])
    pool.topUp()
    expect(t.started, 'two more lanes, the newest first; the first lane still on its game').toEqual(['0:g1', '1:g5', '2:g4'])
    for (const id of ['g1', 'g5', 'g4']) t.gates[id].resolve()
    await t.tick()
    for (const id of ['g3', 'g2']) t.gates[id].resolve()
    expect((await pool.done).length).toBe(3)
    expect(t.started.length).toBe(5)
  })

  it('topUp starts nothing once the pool has ended, or while it winds down (a lane paused, stopped or without its engine)', async () => {
    const ended = stepped(['g1'])
    const pool = runPool(2, ended.queue, ended.lane)
    ended.gates.g1.resolve()
    await pool.done
    ended.queue.add(['g2'], ['g2'])
    pool.topUp()
    expect(ended.lanes()).toBe(1)

    for (const outcome of ['paused', 'stopped', 'unavailable'] as const) {
      const t = stepped(['g2', 'g1'], (lane) => (lane === 0 ? outcome : 'finished'))
      const winding = runPool(2, t.queue, t.lane)
      t.gates.g2.resolve() // lane 0 would take another, but none waits: it ends with `outcome`
      await t.tick()
      t.queue.add(['g3'], ['g3'])
      winding.topUp()
      expect(t.lanes(), outcome).toBe(2)
      t.gates.g1.resolve()
      await t.tick()
      t.gates.g3?.resolve() // lane 1 took it on its way
      expect(await winding.done).toEqual([outcome, 'finished'])
    }
  })

  it('rejects when a lane does', async () => {
    const pool = runPool(1, createWorkQueue(['g1']), () => Promise.reject(new Error('broke')))
    await expect(pool.done).rejects.toThrow('broke')
  })
})

describe('combineOutcomes', () => {
  it('stops over everything, then pauses, then finishes; unavailable only when no lane finished a game or paused', () => {
    expect(combineOutcomes(['finished', 'paused', 'stopped'])).toBe('stopped')
    expect(combineOutcomes(['finished', 'paused', 'finished'])).toBe('paused')
    expect(combineOutcomes(['finished', 'finished'])).toBe('finished')
    expect(combineOutcomes(['unavailable', 'finished']), 'another worker took its game').toBe('finished')
    expect(combineOutcomes(['unavailable', 'paused'])).toBe('paused')
    expect(combineOutcomes(['unavailable', 'unavailable'])).toBe('unavailable')
  })

  it('leaves out lanes that found nothing to take', () => {
    expect(combineOutcomes(['unavailable', 'idle', 'idle']), 'the one game’s worker never loaded').toBe('unavailable')
    expect(combineOutcomes(['idle', 'idle'])).toBe('finished')
  })
})
