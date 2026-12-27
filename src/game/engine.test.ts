import { afterEach, describe, expect, it, vi } from 'vitest'
import { EngineLoadError, createEngine, parseMultiPvLines, uciPvToSan } from './engine'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const FOOLS_MATE_FEN = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'

class FakeWorker {
  static instances: FakeWorker[] = []
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: ((e: Event) => void) | null = null
  sent: string[] = []
  terminated = false
  handler: ((cmd: string, worker: FakeWorker) => void) | null = null

  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeWorker.instances.push(this)
  }

  postMessage(cmd: string) {
    this.sent.push(cmd)
    if (this.handler) {
      this.handler(cmd, this)
      return
    }
    if (cmd === 'uci') queueMicrotask(() => this.emit('uciok'))
    else if (cmd === 'isready') queueMicrotask(() => this.emit('readyok'))
  }

  emit(data: string) {
    if (this.terminated) return
    this.onmessage?.({ data } as MessageEvent)
  }

  terminate() {
    this.terminated = true
  }
}

afterEach(() => {
  FakeWorker.instances = []
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('uciPvToSan', () => {
  it('converts legal UCI principal variations into SAN including captures and castling', () => {
    const san = uciPvToSan(START_FEN, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1'])
    expect(san).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'])
  })

  it('stops cleanly at an illegal or malformed trailing move', () => {
    const san = uciPvToSan(START_FEN, ['e2e4', 'e7e5', 'e1e8'])
    expect(san).toEqual(['e4', 'e5'])
  })
})

describe('parseMultiPvLines', () => {
  it('keeps the deepest non-bound line per multipv index and converts scores to White POV', () => {
    const raw = [
      'info depth 10 multipv 1 score cp -35 pv e7e5 g1f3 b8c6',
      'info depth 12 multipv 1 score cp -20 lowerbound pv e7e5 g1f3',
      'info depth 12 multipv 1 score cp -25 pv c7c5 g1f3 d7d6',
      'info depth 12 multipv 2 score cp -40 pv e7e5 g1f3 b8c6',
      'info depth 12 multipv 3 score mate -3 pv g7g5 d1h5',
    ]
    const parsed = parseMultiPvLines(raw, AFTER_E4_FEN, 3)
    expect(parsed).toHaveLength(3)
    // Black to move: UCI cp -25 means Black is down 25 cp -> White is +25 cp
    expect(parsed[0]).toEqual({
      pvUci: ['c7c5', 'g1f3', 'd7d6'],
      pvSan: ['c5', 'Nf3', 'd6'],
      scoreCp: 25,
      depth: 12,
    })
    expect(parsed[1]).toEqual({
      pvUci: ['e7e5', 'g1f3', 'b8c6'],
      pvSan: ['e5', 'Nf3', 'Nc6'],
      scoreCp: 40,
      depth: 12,
    })
    // Black to move: UCI mate -3 -> White mates in 3 (+3)
    expect(parsed[2]).toEqual({
      pvUci: ['g7g5', 'd1h5'],
      pvSan: ['g5', 'Qh5'],
      mate: 3,
      depth: 12,
    })
  })
})

describe('createEngine.analysePosition', () => {
  it('returns empty lines immediately for finished positions without talking to the worker', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const result = await engine.analysePosition(FOOLS_MATE_FEN)
    expect(result).toEqual({ lines: [] })
    engine.dispose()
  })

  it('runs MultiPV search, converts PVs to SAN, and restores MultiPV=1 before legacy analyse/bestMove', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    worker.handler = (cmd, w) => {
      if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
      else if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
      else if (cmd === 'go depth 11') {
        queueMicrotask(() => {
          w.emit('info depth 11 multipv 1 score cp 32 pv e2e4 e7e5 g1f3')
          w.emit('info depth 11 multipv 2 score cp 24 pv d2d4 d7d5')
          w.emit('bestmove e2e4')
        })
      } else if (cmd === 'go depth 8') {
        queueMicrotask(() => {
          w.emit('info depth 8 score cp 30 pv e2e4')
          w.emit('bestmove e2e4')
        })
      }
    }

    const res = await engine.analysePosition(START_FEN, { depth: 11, multiPv: 2 })
    expect(res.lines).toEqual([
      { pvUci: ['e2e4', 'e7e5', 'g1f3'], pvSan: ['e4', 'e5', 'Nf3'], scoreCp: 32, depth: 11 },
      { pvUci: ['d2d4', 'd7d5'], pvSan: ['d4', 'd5'], scoreCp: 24, depth: 11 },
    ])
    expect(worker.sent).toContain('setoption name MultiPV value 2')

    const legacy = await engine.analyse(START_FEN, 8)
    expect(legacy).toEqual({ ev: { cp: 30 }, best: 'e2e4' })
    expect(worker.sent).toContain('setoption name MultiPV value 1')
    engine.dispose()
  })

  it('serializes concurrent analysePosition calls without interleaving UCI commands', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    let activeGo = 0
    let overlap = false
    worker.handler = (cmd, w) => {
      if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
      else if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
      else if (cmd.startsWith('go ')) {
        activeGo++
        if (activeGo > 1) overlap = true
        setTimeout(() => {
          w.emit('info depth 10 multipv 1 score cp 15 pv e2e4 e7e5')
          w.emit('bestmove e2e4')
          activeGo--
        }, 15)
      }
    }

    const [a, b] = await Promise.all([
      engine.analysePosition(START_FEN, { depth: 10 }),
      engine.analysePosition(START_FEN, { depth: 10 }),
    ])
    expect(overlap).toBe(false)
    expect(a.lines[0].pvSan).toEqual(['e4', 'e5'])
    expect(b.lines[0].pvSan).toEqual(['e4', 'e5'])
    engine.dispose()
  })

  it('returns partial depth gracefully on soft timeout by sending stop without killing the worker', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    worker.handler = (cmd, w) => {
      if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
      else if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
      else if (cmd.startsWith('go ')) {
        queueMicrotask(() => {
          w.emit('info depth 9 multipv 1 score cp 42 pv e2e4 e7e5')
        })
      } else if (cmd === 'stop') {
        queueMicrotask(() => w.emit('bestmove e2e4'))
      }
    }

    const res = await engine.analysePosition(START_FEN, { depth: 18, timeoutMs: 60 })
    expect(worker.sent).toContain('stop')
    expect(worker.terminated).toBe(false)
    expect(res.lines).toEqual([{ pvUci: ['e2e4', 'e7e5'], pvSan: ['e4', 'e5'], scoreCp: 42, depth: 9 }])
    engine.dispose()
  })

  it('aborts cleanly on AbortSignal and keeps the worker alive for subsequent calls', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    const ac = new AbortController()
    let calls = 0
    worker.handler = (cmd, w) => {
      if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
      else if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
      else if (cmd.startsWith('go ')) {
        calls++
        if (calls === 1) {
          queueMicrotask(() => ac.abort())
        } else {
          queueMicrotask(() => {
            w.emit('info depth 10 multipv 1 score cp 20 pv d2d4 d7d5')
            w.emit('bestmove d2d4')
          })
        }
      } else if (cmd === 'stop') {
        queueMicrotask(() => w.emit('bestmove e2e4'))
      }
    }

    await expect(engine.analysePosition(START_FEN, { depth: 15, signal: ac.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(worker.terminated).toBe(false)

    const next = await engine.analysePosition(START_FEN, { depth: 10 })
    expect(next.lines[0].pvSan).toEqual(['d4', 'd5'])
    engine.dispose()
  })

  it('does not send MultiPV commands during normal legacy bestMove calls', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    worker.handler = (cmd, w) => {
      if (cmd === 'uci') queueMicrotask(() => w.emit('uciok'))
      else if (cmd === 'isready') queueMicrotask(() => w.emit('readyok'))
      else if (cmd.startsWith('go ')) queueMicrotask(() => w.emit('bestmove e2e4'))
    }
    expect(await engine.bestMove(START_FEN)).toBe('e2e4')
    expect(worker.sent.some((c) => c.includes('MultiPV'))).toBe(false)
    engine.dispose()
  })

  it('rejects with EngineLoadError on timeout when the worker hangs before uciok', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    worker.handler = () => {
      // Never answers uciok
    }

    await expect(engine.analysePosition(START_FEN, { timeoutMs: 60 })).rejects.toBeInstanceOf(EngineLoadError)
    expect(worker.terminated).toBe(true)
  })

  it('rejects immediately with AbortError when AbortSignal fires before uciok', async () => {
    vi.stubGlobal('Worker', FakeWorker)
    const engine = createEngine('/fake-sf.js')
    const worker = FakeWorker.instances[0]
    worker.handler = () => {
      // Never answers uciok
    }

    const ac = new AbortController()
    const promise = engine.analysePosition(START_FEN, { timeoutMs: 5_000, signal: ac.signal })
    setTimeout(() => ac.abort(), 15)

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
    engine.dispose()
  })
})
