import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import { positionKey } from '../src/tree/annotations'
import type { Analysis, Evaluation } from '../src/tree/types'

/**
 * The search depth of the data scripts (build-evals, the build-tree veto and mistakes, audit-moves). It is written
 * into each evals file and names the shared engine caches, so a change starts fresh ones.
 */
export const ENGINE_DEPTH = 20

export interface EngineOptions {
  depth: number
  hashMb?: number // default 64
  enginePath?: string // default: the resolved stockfish/bin/stockfish-19-single.js
  timeoutMs?: number // default 120_000, per wait (uciok / readyok / bestmove); on timeout the process is killed
}
export interface Engine {
  readonly pid: number
  /** White's point of view. Calls are serialized; rejects on a game-over position or once the process is gone. */
  evaluate(fen: string): Promise<Evaluation>
  /** The eval and the best move (standard UCI), same rules as `evaluate`. */
  analyse(fen: string): Promise<Analysis>
  /** Sends `quit`, ends stdin and waits for the process to exit. Idempotent; resolves even if the process already died. */
  close(): Promise<void>
}

const CLOSE_KILL_MS = 5000

/** A wait that ran past `timeoutMs`; the engine is killed, and the pool retries the position on a fresh one. */
class EngineTimeoutError extends Error {}

/** Full NNUE build, single-threaded (no SharedArrayBuffer). The package has no `exports`, so the subpath resolves. */
function defaultEnginePath(): string {
  return createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-single.js')
}

/** The result of a game-over position, which the engine can't evaluate (`bestmove (none)`); shared with the browser's analysis. */
export { finishedEval as gameOverResult } from '../src/game/finished'

/** Last non-bound `info … score` line → White's view (UCI scores are from the side to move), plus the best move. */
function parseAnalysis(lines: string[], fen: string): Analysis {
  const bestmove = lines.at(-1) ?? ''
  if (bestmove.startsWith('bestmove (none)')) throw new Error(`No legal moves (game over): ${fen}`)
  const best = /^bestmove (\S+)/.exec(bestmove)?.[1] ?? null
  return { ev: parseScore(lines, fen), best }
}

function parseScore(lines: string[], fen: string): Evaluation {
  const bestmove = lines.at(-1) ?? ''

  const scoreLine = lines.findLast(
    (l) => l.startsWith('info') && l.includes(' score ') && !l.includes('lowerbound') && !l.includes('upperbound'),
  )
  const m = scoreLine?.match(/ score (cp|mate) (-?\d+)/)
  if (!m) throw new Error(`No score line before "${bestmove}": ${fen}`)

  const sign = fen.split(' ')[1] === 'b' ? -1 : 1
  const value = sign * Number(m[2]) || 0 // `|| 0` turns -0 into 0
  return m[1] === 'cp' ? { cp: value } : { mate: value }
}

export async function startEngine(opts: EngineOptions): Promise<Engine> {
  const { depth, hashMb = 64, enginePath = defaultEnginePath(), timeoutMs = 120_000 } = opts
  const proc = spawn(process.execPath, [enginePath], { stdio: ['pipe', 'pipe', 'inherit'] })

  /** Set once the process is gone (or closing); every later command rejects with it. */
  let gone: Error | null = null
  let exited = false
  /** The command currently waiting for output: collects lines until `stop` matches. */
  let waiter: { lines: string[]; stop: (line: string) => boolean; resolve: (lines: string[]) => void; reject: (err: Error) => void } | null = null

  const exit = new Promise<void>((resolve) => {
    const finish = (err: Error) => {
      exited = true
      gone ??= err
      waiter?.reject(gone)
      waiter = null
      resolve()
    }
    proc.once('exit', (code, signal) =>
      finish(new Error(`Stockfish (pid ${proc.pid}) exited unexpectedly (code ${code}, signal ${signal})`)),
    )
    proc.once('error', (err) => finish(new Error(`Stockfish process error: ${err.message}`)))
  })
  // A write racing the process's death fails with EPIPE / write-after-end; the exit handler reports it.
  proc.stdin.on('error', () => {})

  createInterface({ input: proc.stdout }).on('line', (line) => {
    if (!waiter) return
    waiter.lines.push(line)
    if (waiter.stop(line)) {
      const { lines, resolve } = waiter
      waiter = null
      resolve(lines)
    }
  })

  /**
   * Writes `cmds` and resolves with every output line up to and including the one matching `stop`.
   * If none arrives within `timeoutMs`, kills the process and rejects (once it has exited) with a "timed out" error.
   */
  function send(cmds: string[], stop: (line: string) => boolean, what: string): Promise<string[]> {
    if (gone) return Promise.reject(gone)
    const reply = new Promise<string[]>((resolve, reject) => {
      const timer = setTimeout(() => {
        const err = new EngineTimeoutError(`Stockfish (pid ${proc.pid}) timed out after ${timeoutMs}ms waiting for ${what}`)
        gone ??= err
        waiter = null
        proc.kill('SIGKILL')
        void exit.then(() => reject(err))
      }, timeoutMs)
      waiter = {
        lines: [],
        stop,
        resolve: (lines) => {
          clearTimeout(timer)
          resolve(lines)
        },
        reject: (err) => {
          clearTimeout(timer)
          reject(err)
        },
      }
    })
    proc.stdin.write(cmds.map((c) => c + '\n').join(''))
    return reply
  }
  const isReady = (l: string) => l === 'readyok'

  await send(['uci'], (l) => l === 'uciok', 'uciok')
  await send(['setoption name Threads value 1', `setoption name Hash value ${hashMb}`, 'isready'], isReady, 'readyok')

  let queue: Promise<unknown> = Promise.resolve()
  let closing: Promise<void> | null = null

  const analyse = (fen: string): Promise<Analysis> => {
    const run = queue.then(async () => {
      await send(['ucinewgame', `position fen ${fen}`, 'isready'], isReady, 'readyok')
      return parseAnalysis(await send([`go depth ${depth}`], (l) => l.startsWith('bestmove'), 'bestmove'), fen)
    })
    queue = run.catch(() => {})
    return run
  }

  return {
    pid: proc.pid as number,

    evaluate: (fen) => analyse(fen).then((a) => a.ev),

    analyse,

    close() {
      closing ??= (async () => {
        if (exited) return
        gone ??= new Error('Engine is closed')
        proc.stdin.end('quit\n')
        const kill = setTimeout(() => proc.kill('SIGKILL'), CLOSE_KILL_MS)
        await exit
        clearTimeout(kill)
      })()
      return closing
    },
  }
}

/** The pool's options; `onResult` gets what the pool returns (an Evaluation or an Analysis). */
type PoolOptions<R> = EngineOptions & {
  workers: number
  /** Times a position whose search timed out is retried, each on a fresh engine (default 2). */
  retries?: number
  onResult?: (fen: string, result: R, done: number, total: number) => void
}

/**
 * Evaluates `fens` on a pool of `min(workers, fens.length)` engines; each engine pulls the next FEN when free.
 * A search that times out is retried on a fresh engine, up to `retries` times per FEN (Stockfish's wasm build
 * now and then never finishes a search on a long run; a fresh process finishes the same position in seconds).
 * Fail-fast: the first rejection stops handing out FENs, lets in-flight calls settle (ignored), then rejects with it.
 * Engines are always closed. Results are keyed by positionKey.
 */
export async function evaluateAll(fens: string[], opts: PoolOptions<Evaluation>): Promise<Map<string, Evaluation>> {
  const { onResult, ...rest } = opts
  const analyses = await analyseAll(fens, { ...rest, onResult: onResult && ((fen, a, done, total) => onResult(fen, a.ev, done, total)) })
  return new Map([...analyses].map(([key, a]) => [key, a.ev]))
}

/** `evaluateAll`, with the best move too. */
export async function analyseAll(fens: string[], opts: PoolOptions<Analysis>): Promise<Map<string, Analysis>> {
  const { workers, retries = 2, onResult, ...engineOpts } = opts
  const results = new Map<string, Analysis>()
  const engines: Engine[] = []
  const errors: unknown[] = [] // errors[0] is the one rethrown
  let next = 0
  let done = 0

  /** Analyses `fen` on the engine in `slot`; a timed-out search kills that engine and runs again on a fresh one. */
  async function analyseWithRetry(slot: number, fen: string): Promise<Analysis> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await engines[slot].analyse(fen)
      } catch (error) {
        if (!(error instanceof EngineTimeoutError) || attempt >= retries || errors.length) throw error
        await engines[slot].close()
        engines[slot] = await startEngine(engineOpts)
      }
    }
  }

  try {
    const started = await Promise.allSettled(
      Array.from({ length: Math.min(workers, fens.length) }, () => startEngine(engineOpts)),
    )
    for (const s of started) {
      if (s.status === 'fulfilled') engines.push(s.value)
      else errors.push(s.reason)
    }
    if (errors.length) throw errors[0]

    const slots = engines.map((_, slot) => slot) // fixed: a slot's engine may be replaced, never added or removed
    await Promise.all(
      slots.map(async (slot) => {
        while (errors.length === 0 && next < fens.length) {
          const fen = fens[next++]
          try {
            const a = await analyseWithRetry(slot, fen)
            if (errors.length) return
            results.set(positionKey(fen), a)
            onResult?.(fen, a, ++done, fens.length)
          } catch (error) {
            errors.push(error)
          }
        }
      }),
    )
    if (errors.length) throw errors[0]
    return results
  } finally {
    await Promise.all(engines.map((e) => e.close()))
  }
}
