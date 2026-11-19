import { useCallback, useEffect, useMemo, useState } from 'react'
import { fensAlong } from '../analysis/derive'
import { createPaceClock } from '../analysis/pace'
import type { Pace } from '../analysis/pace'
import { combineOutcomes, createWorkQueue, poolSize, runLanes } from '../analysis/pool'
import type { LaneOutcome } from '../analysis/pool'
import { createPositionCache } from '../analysis/positionCache'
import type { PositionCache } from '../analysis/positionCache'
import { ANALYSIS_ENGINE, ANALYSIS_NODES, analysisRow, recomputeRow, workList } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import { EngineLoadError, createEngine, engineSupported, engineUrlParam } from '../game/engine'
import type { BotEngine } from '../game/engine'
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
 * cache), and only in the tab holding the `chesster-analysis` Web Lock, which it lets go while paused. Nothing is
 * kept locally but the cache: each start reads the rows again, so a reload or another device carries on where
 * the rows end. A game the engine fails on is skipped until the next start; a worker that can't load leaves its
 * games to the others, and when none loads the queue stops as 'unavailable'. A failed read of the games or the
 * rows, and anything the run doesn't expect, stops it as 'failed' (the counts and rows it had stay) and is logged to the console; `retry`, like any later
 * start, starts it over.
 */
export interface AnalysisQueue {
  /**
   * 'paused': the tab is hidden or a bot game is busy; 'elsewhere': another tab holds the lock and analyses; 'done'
   * with games left: they failed on this start and wait for the next; 'failed': the run itself broke.
   */
  status: 'idle' | 'running' | 'paused' | 'elsewhere' | 'done' | 'unavailable' | 'failed'
  done: number // games with a current analysis
  total: number // games that can be analysed
  rows: Record<string, AnalysisRow> // every row read or written on this start
  pace: Pace // the engine's games on this start and the active time they took, for the time left
  retry: () => void // starts the queue over (after 'failed')
}

/** One cache for the session: book positions repeat across games, and across the queue's starts. */
const cache = createPositionCache(ANALYSIS_ENGINE)

type QueueState = Omit<AnalysisQueue, 'retry'>

const QUEUE_IDLE: QueueState = { status: 'idle', done: 0, total: 0, rows: {}, pace: { games: 0, ms: 0 } }
const LOCK_NAME = 'chesster-analysis'

export function useAnalysisQueue(session: Session, visitSync: VisitSync, botGameBusy: boolean): AnalysisQueue {
  const userId = session.status === 'in' ? session.user.id : null
  const [state, setState] = useState<{ userId: string | null; queue: QueueState }>({ userId: null, queue: QUEUE_IDLE })
  const [gate] = useState(createGate)
  useEffect(() => {
    const update = () => gate.set(document.visibilityState === 'visible' && !botGameBusy)
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [gate, botGameBusy])
  // Starts over (from the rows) whenever a sync of this tab added games (the visit sync's, Refresh's, a connect's), and on Retry.
  const [starts, setStarts] = useState(0)
  const retry = useCallback(() => {
    // A failed queue goes back to idle at once, so the Retry shows it was taken; the new run publishes from there.
    setState((s) => (s.queue.status === 'failed' ? { ...s, queue: { ...s.queue, status: 'idle' } } : s))
    setStarts((n) => n + 1)
  }, [])
  useEffect(() => onGamesAdded(retry), [retry])
  const { settled } = visitSync
  useEffect(() => {
    if (userId === null || !settled) return
    const abort = new AbortController()
    const publish = (queue: QueueState) => {
      if (!abort.signal.aborted) setState({ userId, queue })
    }
    // The run handles a game's failures (its engine, its write) itself; a failed read or anything else stops it: say so, log it.
    runQueue(userId, gate, abort.signal, publish).catch((e: unknown) => {
      if (abort.signal.aborted) return
      console.error('The analysis queue failed', e)
      setState((s) => ({ userId, queue: { ...(s.userId === userId ? s.queue : QUEUE_IDLE), status: 'failed' } }))
    })
    return () => abort.abort()
  }, [userId, settled, starts, gate])
  const queue = userId !== null && state.userId === userId ? state.queue : QUEUE_IDLE
  return useMemo(() => ({ ...queue, retry }), [queue, retry])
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

async function runQueue(userId: string, gate: Gate, signal: AbortSignal, publish: (q: QueueState) => void): Promise<void> {
  // A failed read (here, or of the rows again below) rejects: the queue shows as failed, and Retry or the next start reads again.
  const [games, firstRows] = await Promise.all([loadAccountGames(userId), loadAnalysisRows(userId)])
  let rows = firstRows
  const skipped = new Set<string>() // failed on this start
  let status: QueueState['status'] = 'running'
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
    }, async (waited): Promise<LaneOutcome> => {
      status = 'running'
      // Another tab (or this one, before a pause) may have written rows since they were read.
      if (waited || !rowsJustRead) rows = await loadAnalysisRows(userId)
      rowsJustRead = false
      const next = workList(games, rows)
      show()
      return work(next.recompute, next.analyse)
    })
    if (outcome === 'paused' || outcome === 'finished') continue
    status = outcome === 'unavailable' ? 'unavailable' : 'done'
    return show()
  }

  async function work(recompute: string[], analyse: string[]): Promise<LaneOutcome> {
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
      const outcome = combineOutcomes(await runLanes(poolSize(navigator.hardwareConcurrency), lane))
      // A game put back by a worker that never loaded, after the others had ended: it waits for the next start,
      // so a run never loops on a game it can't start.
      if (outcome === 'finished') for (const id of queue.drain()) skipped.add(id)
      return outcome
    } finally {
      pace.pause()
    }

    /** One worker analysing whole games off the shared queue, newest first, writing each game's row as it finishes. */
    async function lane(): Promise<LaneOutcome> {
      let engine: BotEngine | null = null
      const close = () => engine?.dispose()
      signal.addEventListener('abort', close, { once: true })
      let took = false
      try {
        for (let id = queue.take(); id !== undefined; id = queue.take()) {
          took = true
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
        return took ? 'finished' : 'idle'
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
async function withLock(signal: AbortSignal, onWait: () => void, job: (waited: boolean) => Promise<LaneOutcome>): Promise<LaneOutcome> {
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

