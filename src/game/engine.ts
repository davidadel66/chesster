import { Chess } from 'chess.js'
import { playUci } from '../tree/format'
import type { Analysis, Evaluation } from '../tree/types'
import { finishedEval } from './finished'
import { parseBestMove, parseScore } from './uci'

/**
 * The browser engine for bot games (gamification spec "Bot games"): Stockfish 19 lite as a Web Worker served
 * from `public/engine/` (a separate GPL program; never imported), speaking UCI over postMessage, loaded only
 * when a game starts. The analysis queue (game-analysis spec) runs the same worker, node-limited. `BotEngine` is
 * the seam Playwright fakes with a scripted worker (via `?engine=`, `engineUrlParam`).
 */
export const ENGINE_URL = '/engine/stockfish-19-lite-single.js'
export const ENGINE_LABEL = 'Stockfish 19 (GPL-3.0)'
export const ENGINE_SOURCE_URL = 'https://github.com/nmrugg/stockfish.js/tree/v19.0.0'

/** `?engine=<url>` points bot games and the analysis at another engine worker (e2e: a scripted one); otherwise the served Stockfish. */
export function engineUrlParam(): string | undefined {
  return new URLSearchParams(location.search).get('engine') ?? undefined
}

/** How long one position may take before the analysis gives up on its game for this visit. */
export const ANALYSIS_TIMEOUT_MS = 60_000

/** Default timeout for interactive tutor position analysis (ms). */
export const POSITION_ANALYSIS_TIMEOUT_MS = 8_000

/** Grace period after sending `stop` before treating the worker as wedged (ms). */
const STOP_GRACE_MS = 1_500

/** The engine never answered `uciok`: its worker failed to load or start (or timed out before it did). */
export class EngineLoadError extends Error {
  constructor() {
    super('The engine failed to load')
  }
}

/** How the bot is weakened: Stockfish's Skill Level, or its UCI_Elo limit (which can't go below about 1320). */
export type Strength = { kind: 'skill'; level: number; label: string } | { kind: 'elo'; elo: number; label: string }

/** The lite engine's lowest UCI_Elo; below it the bot plays at Skill 0 (about 1300). */
const ELO_FLOOR = 1320
/** The engine's highest UCI_Elo. */
const ELO_CAP = 3190
/** About how strong Skill 0 plays. */
const SKILL_0_RATING = 1300

/**
 * The bot's strength at a rating (one-tree spec "Bots at your rating"): Skill 0 ("about 1300") under the
 * engine's UCI_Elo floor, else UCI_Elo at it, capped at the engine's 3190.
 */
export function strengthFor(rating: number): Strength {
  if (rating < ELO_FLOOR) return { kind: 'skill', level: 0, label: `about ${SKILL_0_RATING}` }
  const elo = Math.min(rating, ELO_CAP)
  return { kind: 'elo', elo, label: `about ${elo}` }
}

/** The rating a bot game is summarised with: the bot's (1300 at Skill 0). */
export const botRating = (s: Strength): number => (s.kind === 'elo' ? s.elo : SKILL_0_RATING)

/** How long the bot "thinks" before its move, in ms: 600 to 1500, from one `rng()` call. */
export const thinkingDelay = (rng: () => number): number => 600 + Math.floor(rng() * 900)

/** Whether this browser can run the engine (a Web Worker and WebAssembly). */
export function engineSupported(): boolean {
  return typeof Worker === 'function' && typeof WebAssembly === 'object'
}

export interface AnalysePositionOptions {
  /** Target search depth (default 13, clamped to 1..24). */
  depth?: number
  /** Number of principal variations to compute (default 1, clamped to 1..5). */
  multiPv?: number
  /** Soft timeout in ms before sending `stop` (default 8000). */
  timeoutMs?: number
  /** Optional cancellation signal. */
  signal?: AbortSignal
}

export interface PositionLine {
  pvUci: string[]
  pvSan: string[]
  /** Centipawn score from White's point of view (matches `Evaluation`). */
  scoreCp?: number
  /** Forced mate in N moves from White's point of view (+N White mates, -N Black mates). */
  mate?: number
  depth: number
}

export interface PositionAnalysis {
  lines: PositionLine[]
}

/** Converts a UCI principal variation starting at `fen` into SAN, stopping cleanly if any move is invalid. */
export function uciPvToSan(fen: string, pvUci: string[]): string[] {
  const chess = new Chess(fen)
  const out: string[] = []
  for (const uci of pvUci) {
    try {
      out.push(playUci(chess, uci).san)
    } catch {
      break
    }
  }
  return out
}

const UCI_MOVE_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/

/**
 * Extracts the deepest non-bound MultiPV lines from raw UCI `info` output, ordered by `multipv` index (1..N),
 * with scores normalized to White's point of view and UCI PVs converted to SAN via `chess.js`.
 */
export function parseMultiPvLines(lines: string[], fen: string, maxLines = 1): PositionLine[] {
  const sign = fen.split(' ')[1] === 'b' ? -1 : 1
  const byPv = new Map<number, { depth: number; scoreCp?: number; mate?: number; pvUci: string[] }>()

  for (const line of lines) {
    if (!line.startsWith('info ')) continue
    if (line.includes('lowerbound') || line.includes('upperbound')) continue

    const depthMatch = /\bdepth (\d+)\b/.exec(line)
    const scoreMatch = /\bscore (cp|mate) (-?\d+)\b/.exec(line)
    const pvIdx = line.indexOf(' pv ')
    if (!depthMatch || !scoreMatch || pvIdx === -1) continue

    const depth = Number(depthMatch[1])
    const mpvMatch = /\bmultipv (\d+)\b/.exec(line)
    const mpv = mpvMatch ? Number(mpvMatch[1]) : 1
    if (mpv < 1 || mpv > maxLines) continue

    const pvTokens = line
      .slice(pvIdx + 4)
      .trim()
      .split(/\s+/)
      .filter((t) => UCI_MOVE_RE.test(t))
    if (pvTokens.length === 0) continue

    const rawScore = Number(scoreMatch[2])
    const whiteScore = sign * rawScore || 0
    const prev = byPv.get(mpv)
    if (!prev || depth >= prev.depth) {
      byPv.set(mpv, {
        depth,
        ...(scoreMatch[1] === 'cp' ? { scoreCp: whiteScore } : { mate: whiteScore }),
        pvUci: pvTokens,
      })
    }
  }

  return [...byPv.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, entry]) => {
      const pvSan = uciPvToSan(fen, entry.pvUci)
      return {
        pvUci: entry.pvUci.slice(0, pvSan.length),
        pvSan,
        ...(entry.scoreCp !== undefined ? { scoreCp: entry.scoreCp } : {}),
        ...(entry.mate !== undefined ? { mate: entry.mate } : {}),
        depth: entry.depth,
      }
    })
    .filter((entry) => entry.pvSan.length > 0)
}

function makeAbortError(): Error {
  const err = new Error('Position analysis aborted')
  err.name = 'AbortError'
  return err
}

export interface BotEngine {
  setStrength(strength: Strength): Promise<void>
  /** The bot's move for `fen` (standard UCI); rejects once the engine is gone. */
  bestMove(fen: string): Promise<string>
  /** The eval (White's view) and best move at `depth`, for scoring; `ev` is null when the engine answered without a score (the caller leaves the position out). */
  analyse(fen: string, depth: number): Promise<{ ev: Evaluation | null; best: string | null }>
  /**
   * The eval (White's view) and best move after `nodes` nodes, from a fresh `ucinewgame`, so the answer depends
   * only on the position and the limit. A finished position is scored by `finishedEval` and never sent. Past
   * `ANALYSIS_TIMEOUT_MS` the engine is closed and the call rejects (an `EngineLoadError` if it never started).
   */
  analyseNodes(fen: string, nodes: number): Promise<Analysis>
  /**
   * Serialized, timeout- and abort-protected MultiPV search for the chess tutor.
   * Scores are in White's point of view and PV moves are converted to SAN via `chess.js`.
   */
  analysePosition(fen: string, opts?: AnalysePositionOptions): Promise<PositionAnalysis>
  dispose(): void
}

export type Engine = BotEngine

const MOVE_TIME_MS = 400

export function createEngine(url: string = ENGINE_URL): BotEngine {
  const worker = new Worker(url)
  let gone: Error | null = null
  let loaded = false // `uciok` came back
  let currentMultiPv = 1
  let waiter: { lines: string[]; stop: (line: string) => boolean; resolve: (lines: string[]) => void; reject: (e: Error) => void } | null = null
  worker.onmessage = (e: MessageEvent) => {
    const line = typeof e.data === 'string' ? e.data : String(e.data)
    if (!waiter) return
    waiter.lines.push(line)
    if (waiter.stop(line)) {
      const { lines, resolve } = waiter
      waiter = null
      resolve(lines)
    }
  }
  const fail = (e: Error) => {
    gone ??= e
    waiter?.reject(gone)
    waiter = null
    worker.terminate()
  }
  worker.onerror = () => fail(loaded ? new Error('The engine stopped') : new EngineLoadError())
  const send = (cmds: string[], stop: (line: string) => boolean): Promise<string[]> => {
    if (gone) return Promise.reject(gone)
    return new Promise((resolve, reject) => {
      waiter = { lines: [], stop, resolve, reject }
      for (const c of cmds) worker.postMessage(c)
    })
  }
  let queue: Promise<unknown> = Promise.resolve()
  const run = <T>(job: () => Promise<T>): Promise<T> => {
    const p = queue.then(job)
    queue = p.catch(() => {})
    return p
  }
  const ready = run(async () => {
    await send(['uci'], (l) => l === 'uciok')
    loaded = true
    await send(['isready'], (l) => l === 'readyok')
  })
  const ensureMultiPv = async (multiPv: number) => {
    if (currentMultiPv === multiPv) return
    await send([`setoption name MultiPV value ${multiPv}`, 'isready'], (l) => l === 'readyok')
    currentMultiPv = multiPv
  }
  const go = (fen: string, goCmd: string) =>
    send(['ucinewgame', `position fen ${fen}`, goCmd], (l) => l.startsWith('bestmove'))

  return {
    setStrength: (s) =>
      run(async () => {
        await ready
        const opts =
          s.kind === 'skill'
            ? [`setoption name Skill Level value ${s.level}`]
            : ['setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${s.elo}`]
        await send([...opts, 'isready'], (l) => l === 'readyok')
      }),
    bestMove: (fen) =>
      run(async () => {
        await ready
        await ensureMultiPv(1)
        const lines = await go(fen, `go movetime ${MOVE_TIME_MS}`)
        const best = parseBestMove(lines.at(-1) ?? '')
        if (best === null) throw new Error(`No move for ${fen}`)
        return best
      }),
    analyse: (fen, depth) =>
      run(async () => {
        await ready
        await ensureMultiPv(1)
        const lines = await go(fen, `go depth ${depth}`)
        return { ev: parseScore(lines, fen), best: parseBestMove(lines.at(-1) ?? '') }
      }),
    analyseNodes: (fen, nodes) => {
      const over = finishedEval(fen)
      if (over) return Promise.resolve({ ev: over, best: null })
      return run(async () => {
        const timer = setTimeout(() => fail(loaded ? new Error(`No answer in ${ANALYSIS_TIMEOUT_MS / 1000} s`) : new EngineLoadError()), ANALYSIS_TIMEOUT_MS)
        try {
          await ready
          await ensureMultiPv(1)
          const lines = await go(fen, `go nodes ${nodes}`)
          const ev = parseScore(lines, fen)
          const best = parseBestMove(lines.at(-1) ?? '')
          if (ev === null || best === null) throw new Error(`No analysis for ${fen}`)
          return { ev, best }
        } finally {
          clearTimeout(timer)
        }
      })
    },
    analysePosition: (fen, opts = {}) => {
      const { depth = 13, multiPv = 1, timeoutMs = POSITION_ANALYSIS_TIMEOUT_MS, signal } = opts
      if (signal?.aborted) return Promise.reject(makeAbortError())
      if (gone) return Promise.reject(gone)
      const over = finishedEval(fen)
      if (over) return Promise.resolve({ lines: [] })
      const clampedDepth = Math.max(1, Math.min(24, Math.floor(depth)))
      const clampedMultiPv = Math.max(1, Math.min(5, Math.floor(multiPv)))
      const clampedTimeout = Math.max(50, Math.floor(timeoutMs))

      // Register load timeout and pre-queue abort BEFORE waiting on `queue` (which `ready` holds while `!loaded`).
      let jobStarted = false
      let preLoadTimer: ReturnType<typeof setTimeout> | null = null
      if (!loaded) {
        preLoadTimer = setTimeout(() => {
          if (!loaded && !jobStarted) fail(new EngineLoadError())
        }, clampedTimeout)
      }

      let rejectPreAbort: ((err: Error) => void) | null = null
      const preAbortPromise = signal
        ? new Promise<never>((_resolve, reject) => {
            rejectPreAbort = reject
          })
        : null
      const onPreAbort = () => {
        if (jobStarted) return
        if (preLoadTimer !== null) {
          clearTimeout(preLoadTimer)
          preLoadTimer = null
        }
        rejectPreAbort?.(makeAbortError())
        rejectPreAbort = null
      }
      signal?.addEventListener('abort', onPreAbort, { once: true })

      const jobPromise = run(async () => {
        jobStarted = true
        if (preLoadTimer !== null) {
          clearTimeout(preLoadTimer)
          preLoadTimer = null
        }
        signal?.removeEventListener('abort', onPreAbort)
        if (signal?.aborted) throw makeAbortError()

        let timedOut = false
        let aborted = false
        let searching = false
        let stopIssued = false
        let graceTimer: ReturnType<typeof setTimeout> | null = null

        const issueStop = () => {
          if (stopIssued || gone) return
          stopIssued = true
          worker.postMessage('stop')
          graceTimer = setTimeout(() => {
            fail(new Error(`Engine did not stop within ${STOP_GRACE_MS} ms`))
          }, STOP_GRACE_MS)
        }

        const requestStop = (reason: 'timeout' | 'abort') => {
          if (reason === 'timeout') timedOut = true
          else aborted = true
          if (!loaded) {
            if (reason === 'timeout') fail(new EngineLoadError())
            return
          }
          if (searching) issueStop()
        }

        const onAbort = () => requestStop('abort')
        signal?.addEventListener('abort', onAbort, { once: true })
        const timer = setTimeout(() => requestStop('timeout'), clampedTimeout)

        try {
          await ready
          if (aborted) throw makeAbortError()
          if (timedOut) throw new Error(`Position analysis timed out after ${clampedTimeout} ms`)
          await ensureMultiPv(clampedMultiPv)
          if (aborted) throw makeAbortError()
          if (timedOut) throw new Error(`Position analysis timed out after ${clampedTimeout} ms`)
          searching = true
          const lines = await go(fen, `go depth ${clampedDepth}`)
          searching = false
          if (aborted) throw makeAbortError()
          const parsed = parseMultiPvLines(lines, fen, clampedMultiPv)
          if (timedOut && parsed.length === 0) {
            throw new Error(`Position analysis timed out after ${clampedTimeout} ms`)
          }
          return { lines: parsed }
        } finally {
          searching = false
          clearTimeout(timer)
          if (graceTimer !== null) clearTimeout(graceTimer)
          signal?.removeEventListener('abort', onAbort)
        }
      })

      if (!preAbortPromise) return jobPromise
      // Prevent unhandled rejection from `jobPromise` if `preAbortPromise` wins the race while queued.
      jobPromise.catch(() => {})
      return Promise.race([jobPromise, preAbortPromise]).finally(() => {
        if (preLoadTimer !== null) {
          clearTimeout(preLoadTimer)
          preLoadTimer = null
        }
        signal?.removeEventListener('abort', onPreAbort)
      })
    },
    // A call under way rejects at once (the analysis's workers let go of the Web Lock and the position cache).
    dispose: () => fail(new Error('The engine is closed')),
  }
}

export const startEngine = createEngine

