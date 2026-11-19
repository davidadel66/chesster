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

export interface BotEngine {
  setStrength(strength: Strength): Promise<void>
  /** The bot's move for `fen` (standard UCI); rejects once the engine is gone. */
  bestMove(fen: string): Promise<string>
  /** The eval (White's view) and best move at `depth`, for scoring. */
  /** `ev` is null when the engine answered without a score (the caller leaves the position out). */
  analyse(fen: string, depth: number): Promise<{ ev: Evaluation | null; best: string | null }>
  /**
   * The eval (White's view) and best move after `nodes` nodes, from a fresh `ucinewgame`, so the answer depends
   * only on the position and the limit. A finished position is scored by `finishedEval` and never sent. Past
   * `ANALYSIS_TIMEOUT_MS` the engine is closed and the call rejects (an `EngineLoadError` if it never started).
   */
  analyseNodes(fen: string, nodes: number): Promise<Analysis>
  dispose(): void
}

const MOVE_TIME_MS = 400

export function createEngine(url: string = ENGINE_URL): BotEngine {
  const worker = new Worker(url)
  let gone: Error | null = null
  let loaded = false // `uciok` came back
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
        const lines = await go(fen, `go movetime ${MOVE_TIME_MS}`)
        const best = parseBestMove(lines.at(-1) ?? '')
        if (best === null) throw new Error(`No move for ${fen}`)
        return best
      }),
    analyse: (fen, depth) =>
      run(async () => {
        await ready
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
    // A call under way rejects at once (the analysis's workers let go of the Web Lock and the position cache).
    dispose: () => fail(new Error('The engine is closed')),
  }
}
