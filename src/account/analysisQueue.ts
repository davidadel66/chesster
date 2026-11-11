import { useEffect, useState } from 'react'
import { fensAlong } from '../analysis/derive'
import { combineOutcomes, createWorkQueue, poolSize, runLanes } from '../analysis/pool'
import type { LaneOutcome, Pace } from '../analysis/pool'
import { createPositionCache } from '../analysis/positionCache'
import type { PositionCache } from '../analysis/positionCache'
import { ANALYSIS_ENGINE, ANALYSIS_NODES, analysisRow, recomputeRow, workList } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import { EngineLoadError, createEngine, engineSupported, engineUrlParam } from '../game/engine'
import type { BotEngine } from '../game/engine'
import type { GameSummary } from '../progress/progress'
import type { Evaluation } from '../tree/types'
import { loadAnalysisRows, saveAnalysisRow } from './analysis'
import { onGamesAdded } from './connections'
import { loadAccountGames } from './games'
import type { Session } from './session'
import type { VisitSync } from './visitSync'

/**
 * The analysis queue (game-analysis spec "The engine and the queue"; ADR 0005): Root holds it beside the visit
 * sync. Signed in, once the visit sync has settled (and again whenever a sync of this tab added games), it reads the account's games
 * and analysis rows, then works through `workList`: recomputes stale rows without the engine, then analyses
 * the games in a pool of Stockfish lite workers (`poolSize`: one per core but one, at most four), each worker a
 * whole game at a time off one queue, newest first, at `ANALYSIS_NODES` a position, through the session's
 * position cache; each finished game's row is upserted as it lands. It runs only while the tab is visible and no
 * bot game is busy (each worker's current position finishes; its game starts over on return, mostly from the
 * cache), and only in the tab holding the `e4pawn-analysis` Web Lock, which it lets go while paused. Nothing is
 * kept locally but the cache: each start reads the rows again, so a reload or another device carries on where
 * the rows end. A game the engine fails on is skipped until the next start; a worker that can't load leaves its
 * games to the others, and when none loads the queue stops as 'unavailable'.
 */
export interface AnalysisQueue {
  /** 'paused': the tab is hidden or a bot game is busy; 'elsewhere': another tab holds the lock and analyses. */
  status: 'idle' | 'running' | 'paused' | 'elsewhere' | 'done' | 'unavailable'
  done: number // games with a current analysis
  total: number // games that can be analysed
  rows: Record<string, AnalysisRow> // every row read or written on this start
  pace: Pace // the engine's games on this start and the active time they took, for the time left
}

/** One cache for the session: book positions repeat across games, and across the queue's starts. */
const cache = createPositionCache(ANALYSIS_ENGINE)

const QUEUE_IDLE: AnalysisQueue = { status: 'idle', done: 0, total: 0, rows: {}, pace: { games: 0, ms: 0 } }
const LOCK_NAME = 'e4pawn-analysis'

export function useAnalysisQueue(session: Session, visitSync: VisitSync, botGameBusy: boolean): AnalysisQueue {
  const userId = session.status === 'in' ? session.user.id : null
  const [state, setState] = useState<{ userId: string | null; queue: AnalysisQueue }>({ userId: null, queue: QUEUE_IDLE })
  const [gate] = useState(createGate)
  useEffect(() => {
    const update = () => gate.set(document.visibilityState === 'visible' && !botGameBusy)
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [gate, botGameBusy])
  // Starts over (from the rows) whenever a sync of this tab added games: the visit sync's, Refresh's, a connect's.
  const [added, setAdded] = useState(0)
  useEffect(() => onGamesAdded(() => setAdded((n) => n + 1)), [])
  const { settled } = visitSync
  useEffect(() => {
    if (userId === null || !settled) return
    const abort = new AbortController()
    const publish = (queue: AnalysisQueue) => {
      if (!abort.signal.aborted) setState({ userId, queue })
    }
    runQueue(userId, gate, abort.signal, publish).catch(() => {}) // anything left over waits for the next start
    return () => abort.abort()
  }, [userId, settled, added, gate])
  return userId !== null && state.userId === userId ? state.queue : QUEUE_IDLE
}

/** Open while the tab is visible and no bot game is busy; `wait` resolves once it is (or the run is cancelled). */
interface Gate {
  readonly open: boolean
  set(open: boolean): void
  wait(signal: AbortSignal): Promise<void>
}

function createGate(): Gate {
  let open = false
  let waiters: (() => void)[] = []
  return {
    get open() {
      return open
    },
    set(next) {
      open = next
      if (!open) return
      const ready = waiters
      waiters = []
      for (const wake of ready) wake()
    },
    wait: (signal) =>
      open || signal.aborted
        ? Promise.resolve()
        : new Promise((resolve) => {
            const wake = () => {
              signal.removeEventListener('abort', wake)
              waiters = waiters.filter((w) => w !== wake)
              resolve()
            }
            waiters.push(wake)
            signal.addEventListener('abort', wake, { once: true })
          }),
  }
}

type Outcome = LaneOutcome

async function runQueue(userId: string, gate: Gate, signal: AbortSignal, publish: (q: AnalysisQueue) => void): Promise<void> {
  let games: Record<string, GameSummary>
  let rows: Record<string, AnalysisRow>
  try {
    ;[games, rows] = await Promise.all([loadAccountGames(userId), loadAnalysisRows(userId)])
  } catch {
    return // a failed read: the next start tries again
  }
  const skipped = new Set<string>() // failed on this start
  let status: AnalysisQueue['status'] = 'running'
  const pace = createPaceClock()
  const show = () => {
    const { done, total } = workList(games, rows)
    publish({ status, done, total, rows, pace: pace.now() }) // `rows` is replaced, never changed in place
  }
  let rowsJustRead = true
  for (;;) {
    if (signal.aborted) return
    const plan = workList(games, rows)
    if (![...plan.recompute, ...plan.analyse].some((id) => !skipped.has(id))) {
      status = 'done'
      return show()
    }
    status = gate.open ? 'running' : 'paused'
    show()
    await gate.wait(signal)
    if (signal.aborted) return
    const outcome = await withLock(signal, () => {
      status = 'elsewhere'
      show()
    }, async (waited): Promise<Outcome> => {
      status = 'running'
      // Another tab (or this one, before a pause) may have written rows since they were read.
      if (waited || !rowsJustRead) {
        try {
          rows = await loadAnalysisRows(userId)
        } catch {
          return 'stopped'
        }
      }
      rowsJustRead = false
      const next = workList(games, rows)
      show()
      return work(next.recompute, next.analyse)
    })
    if (outcome === 'paused' || outcome === 'finished') continue
    status = outcome === 'unavailable' ? 'unavailable' : 'done'
    return show()
  }

  async function work(recompute: string[], analyse: string[]): Promise<Outcome> {
    for (const id of recompute) {
      if (signal.aborted) return 'stopped'
      if (!gate.open) return 'paused'
      if (skipped.has(id)) continue
      try {
        const row = recomputeRow(rows[id], games[id], Date.now())
        await saveAnalysisRow(userId, row)
        rows = { ...rows, [id]: row }
        show()
      } catch {
        skipped.add(id)
      }
    }
    const queue = createWorkQueue(analyse.filter((id) => !skipped.has(id)))
    pace.resume()
    try {
      // Before loading any engine: a lock taken while hidden loads nothing.
      if (!gate.open) return 'paused'
      if (!engineSupported()) return 'unavailable'
      const outcomes = await runLanes(poolSize(navigator.hardwareConcurrency), lane)
      return combineOutcomes(outcomes, !queue.empty())
    } finally {
      pace.pause()
    }

    /** One worker analysing whole games off the shared queue, newest first, writing each game's row as it finishes. */
    async function lane(): Promise<Outcome> {
      let engine: BotEngine | null = null
      const close = () => engine?.dispose()
      signal.addEventListener('abort', close, { once: true })
      try {
        for (let id = queue.take(); id !== undefined; id = queue.take()) {
          if (signal.aborted) return 'stopped'
          if (!gate.open) {
            queue.putBack(id)
            return 'paused'
          }
          try {
            engine ??= createEngine(engineUrlParam())
          } catch {
            queue.putBack(id)
            return 'unavailable'
          }
          const game = games[id]
          let analysed: Awaited<ReturnType<typeof analyseGame>>
          try {
            analysed = await analyseGame(engine, game.moves ?? [], cache, gate, signal)
          } catch (e) {
            if (signal.aborted) return 'stopped'
            // This worker never loaded: the other workers take its game, and the run is unavailable only if theirs didn't either.
            if (e instanceof EngineLoadError) {
              queue.putBack(id)
              return 'unavailable'
            }
            skipped.add(id)
            engine.dispose() // a timed-out or failed engine is gone; the next game gets a new one
            engine = null
            continue
          }
          if (analysed === 'paused' || analysed === 'stopped') return analysed
          pace.finished()
          try {
            const row = analysisRow(id, game, analysed.evals, analysed.best, Date.now())
            await saveAnalysisRow(userId, row)
            rows = { ...rows, [id]: row }
            show()
          } catch {
            skipped.add(id) // a failed write (or derivation): the engine is fine, the game waits for the next start
          }
        }
        return 'finished'
      } finally {
        signal.removeEventListener('abort', close)
        close()
      }
    }
  }
}

/** Every position of the game in turn, through the cache; stops between positions when the gate closes or the run is cancelled. */
async function analyseGame(
  engine: BotEngine,
  moves: string[],
  cache: PositionCache,
  gate: Gate,
  signal: AbortSignal,
): Promise<{ evals: Evaluation[]; best: (string | null)[] } | 'paused' | 'stopped'> {
  const evals: Evaluation[] = []
  const best: (string | null)[] = []
  for (const fen of fensAlong(moves)) {
    if (signal.aborted) return 'stopped'
    if (!gate.open) return 'paused'
    const position = await cache.analyse(fen, () => engine.analyseNodes(fen, ANALYSIS_NODES))
    evals.push(position.ev)
    best.push(position.best)
  }
  return { evals, best }
}

/**
 * Runs `job` holding the Web Lock, so one tab analyses; waits for it while another tab holds it (`onWait`, then `waited`). A browser
 * without `navigator.locks` just runs (an upsert of the same row twice is harmless).
 */
async function withLock(signal: AbortSignal, onWait: () => void, job: (waited: boolean) => Promise<Outcome>): Promise<Outcome> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks
  if (!locks) return job(false)
  try {
    const now = await locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => (lock ? { outcome: await job(false) } : null))
    if (now) return now.outcome
    onWait()
    return await locks.request(LOCK_NAME, { signal }, () => job(true))
  } catch (e) {
    if (signal.aborted) return 'stopped'
    throw e
  }
}

/** The pace of this start: games the engine finished, and the time spent analysing (the clock stops while paused). */
function createPaceClock() {
  let games = 0
  let ms = 0
  let since: number | null = null
  return {
    resume: () => void (since ??= Date.now()),
    pause: () => {
      if (since !== null) ms += Date.now() - since
      since = null
    },
    finished: () => void games++,
    now: (): Pace => ({ games, ms: ms + (since === null ? 0 : Date.now() - since) }),
  }
}
