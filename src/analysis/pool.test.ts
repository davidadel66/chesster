import { describe, expect, it } from 'vitest'
import { combineOutcomes, createWorkQueue, poolSize, runLanes } from './pool'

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

describe('runLanes', () => {
  it('runs up to `size` lanes at once over one queue, newest first, each game once', async () => {
    const started: string[] = []
    const gates: Record<string, ReturnType<typeof deferred>> = {}
    let running = 0
    let most = 0
    const queue = createWorkQueue(['g5', 'g4', 'g3', 'g2', 'g1'])
    const done = runLanes(3, async (lane) => {
      for (let id = queue.take(); id !== undefined; id = queue.take()) {
        started.push(`${lane}:${id}`)
        running++
        most = Math.max(most, running)
        gates[id] = deferred()
        await gates[id].promise
        running--
      }
      return 'finished' as const
    })
    await Promise.resolve()
    expect(started).toEqual(['0:g5', '1:g4', '2:g3'])
    gates.g4.resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(started.at(-1), 'the free lane takes the next newest').toBe('1:g2')
    for (const id of ['g5', 'g3', 'g2']) gates[id].resolve()
    await new Promise((r) => setTimeout(r, 0))
    gates.g1.resolve()
    expect(await done).toEqual(['finished', 'finished', 'finished'])
    expect(most).toBe(3)
    expect(started.map((s) => s.split(':')[1]).sort()).toEqual(['g1', 'g2', 'g3', 'g4', 'g5'])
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
