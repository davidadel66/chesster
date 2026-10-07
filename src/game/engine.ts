import type { BandId } from '../openings'
import type { Analysis } from '../tree/types'
import { parseBestMove, parseScore } from './uci'

/**
 * The browser engine for bot games (gamification spec "Bot games"): Stockfish 19 lite as a Web Worker served
 * from `public/engine/` (a separate GPL program; never imported), speaking UCI over postMessage, loaded only
 * when a game starts. `BotEngine` is the seam Playwright fakes with a scripted worker (via `engineUrl`).
 */
export const ENGINE_URL = '/engine/stockfish-19-lite-single.js'
export const ENGINE_LABEL = 'Stockfish 19 (GPL-3.0)'
export const ENGINE_SOURCE_URL = 'https://github.com/nmrugg/stockfish.js/tree/v19.0.0'

/** How the bot is weakened: Stockfish's Skill Level, or its UCI_Elo limit (which can't go below about 1320). */
export type Strength = { kind: 'skill'; level: number; label: string } | { kind: 'elo'; elo: number; label: string }

/** The bot's strength per level (bot-games research): Skill 0 under 1400, about 1600 and about 2000 above. */
export function strengthFor(bandId: BandId): Strength {
  if (bandId === 'u1400') return { kind: 'skill', level: 0, label: 'about 1300' }
  if (bandId === '1400-1800') return { kind: 'elo', elo: 1600, label: 'about 1600' }
  return { kind: 'elo', elo: 2000, label: 'about 2000' }
}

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
  analyse(fen: string, depth: number): Promise<Analysis>
  dispose(): void
}

const MOVE_TIME_MS = 400

export function createEngine(url: string = ENGINE_URL): BotEngine {
  const worker = new Worker(url)
  let gone: Error | null = null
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
  worker.onerror = () => {
    gone ??= new Error('The engine failed to load')
    waiter?.reject(gone)
    waiter = null
  }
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
        return { ev: parseScore(lines, fen) ?? { cp: 0 }, best: parseBestMove(lines.at(-1) ?? '') }
      }),
    dispose: () => {
      gone ??= new Error('The engine is closed')
      worker.terminate()
    },
  }
}
