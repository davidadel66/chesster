import { useCallback, useEffect, useMemo, useState } from 'react'
import { fensAlong } from '../analysis/derive'
import { createPaceClock } from '../analysis/pace'
import type { Pace } from '../analysis/pace'
import { combineOutcomes, createWorkQueue, poolSize, runPool } from '../analysis/pool'
import type { LaneOutcome, Pool, WorkQueue } from '../analysis/pool'
import { createPositionCache } from '../analysis/positionCache'
import type { PositionCache } from '../analysis/positionCache'
import { ANALYSIS_ENGINE, ANALYSIS_NODES, analysisRow, currentRows, gamesDelta, recomputeRow, sameMoves, workList } from '../analysis/queue'
import type { AnalysisRow, WorkList } from '../analysis/queue'
import { EngineLoadError, createEngine, engineSupported, engineUrlParam } from '../game/engine'
import type { BotEngine } from '../game/engine'
import type { GameSummary } from '../progress/progress'
import type { Evaluation } from '../tree/types'
import type { AccountStore } from './accountData'
import { loadAnalysisRows, saveAnalysisRow } from './analysis'
import type { Session } from './session'

/**
 * The analysis queue (game-analysis spec "The engine and the queue"; ADR 0005; fast-sync spec "The analysis queue
 * keeps going"): Root holds it beside the account store. Signed in, as soon as the store's games and analysis
 * rows are read (it reads nothing itself, and waits for no sync), it works through `workList`: recomputes stale
 * rows without the engine, then analyses the games in a pool of Stockfish lite workers (`poolSize`: one per core
 * but one, at most four), each worker a whole game at a time off one queue, newest first, at `ANALYSIS_NODES` a
 * position, through the session's position cache; each finished game's row is upserted as it lands and put in the
 * store. When the store's games change (a sync landed, a site went) it carries on: the new games join the queue
 * ahead of the ones waiting, the gone ones leave it, and the workers finish the games they are on (`gamesDelta`);
 * with nothing left it waits for the next change. It runs only while the tab is visible and no bot game is busy
 * (each worker's current position finishes; its game starts over on return, mostly from the cache), and only in
 * the tab holding the `chesster-analysis` Web Lock, which it lets go while paused. Nothing is kept locally but the
 * cache: a reload or another device carries on where the rows end, and a tab that waited for the lock, or was
 * hidden, reads the rows again before it works. A game the engine fails on is skipped until games are added or
 * the next start; a worker that can't load leaves its games to the others, and when none loads the queue is
 * 'unavailable'. A failed read of the rows, and anything the run doesn't expect, stops it as 'failed' (the counts
 * it had stay) and is logged to the console; `retry` starts it over.
 */
export interface AnalysisQueue {
  /**
   * 'paused': the tab is hidden or a bot game is busy; 'elsewhere': another tab holds the lock and analyses; 'done'
   * with games left: they failed and wait; 'failed': the run itself broke, or the store's rows couldn't be read.
   */
  status: 'idle' | 'running' | 'paused' | 'elsewhere' | 'done' | 'unavailable' | 'failed'
  done: number // games with a current analysis
  total: number // games that can be analysed
  pace: Pace // the engine's games on this run and the active time they took, for the time left
  retry: () => void // starts the queue over (after 'failed')
}

/** One cache for the session: book positions repeat across games, and across the queue's starts. */
const cache = createPositionCache(ANALYSIS_ENGINE)

type Games = Record<string, GameSummary>
type Rows = Record<string, AnalysisRow>
type QueueState = Omit<AnalysisQueue, 'retry'>

const QUEUE_IDLE: QueueState = { status: 'idle', done: 0, total: 0, pace: { games: 0, ms: 0 } }
/** The store's rows couldn't be read: nothing can start, and Retry reads them. */
const ROWS_FAILED: QueueState = { ...QUEUE_IDLE, status: 'failed' }
const LOCK_NAME = 'chesster-analysis'

export function useAnalysisQueue(
  session: Session,
  account: Pick<AccountStore, 'games' | 'analysis' | 'putAnalysisRow' | 'setAnalysis' | 'reload'>,
  botGameBusy: boolean,
): AnalysisQueue {
  const userId = session.status === 'in' ? session.user.id : null
  const [state, setState] = useState<{ userId: string | null; queue: QueueState }>({ userId: null, queue: QUEUE_IDLE })
  const [gate] = useState(createGate)
  useEffect(() => {
    const update = () => gate.set(document.visibilityState === 'visible' && !botGameBusy)
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [gate, botGameBusy])

  // The store's games and rows as the run reads them: kept current here (before the run's own effect), the run told
  // of each change of the games. Not state synced in an effect (CLAUDE.md): the run is outside React and outlives
  // renders, so the effects are what hands it the store.
  const { putAnalysisRow, setAnalysis, reload } = account
  const games = account.games.status === 'done' ? account.games.value : null
  const rows = account.analysis.status === 'done' ? account.analysis.value : null
  const [feed] = useState(createFeed)
  useEffect(() => feed.setGames(games), [feed, games])
  useEffect(() => feed.setRows(rows), [feed, rows])

  const ready = userId !== null && games !== null && rows !== null
  const unread = userId !== null && account.analysis.status === 'error'
  const [starts, setStarts] = useState(0)
  const retry = useCallback(() => {
    // The rows were never read: read them (the run starts when they land).
    if (unread) return reload('analysis')
    // A failed queue goes back to idle at once, so the Retry shows it was taken; the new run publishes from there.
    setState((s) => (s.queue.status === 'failed' ? { ...s, queue: { ...s.queue, status: 'idle' } } : s))
    setStarts((n) => n + 1)
  }, [unread, reload])
  useEffect(() => {
    if (userId === null || !ready) return
    const abort = new AbortController()
    const publish = (queue: QueueState) => {
      if (!abort.signal.aborted) setState({ userId, queue })
    }
    const store: RunStore = { ...feed.read, putRow: putAnalysisRow, setRows: setAnalysis }
    // The run handles a game's failures (its engine, its write) itself; a failed read or anything else stops it: say so, log it.
    runQueue(userId, store, gate, abort.signal, publish).catch((e: unknown) => {
      if (abort.signal.aborted) return
      console.error('The analysis queue failed', e)
      setState((s) => ({ userId, queue: { ...(s.userId === userId ? s.queue : QUEUE_IDLE), status: 'failed' } }))
    })
    return () => abort.abort()
  }, [userId, ready, starts, gate, feed, putAnalysisRow, setAnalysis])
  const queue = unread ? ROWS_FAILED : userId !== null && state.userId === userId ? state.queue : QUEUE_IDLE
  return useMemo(() => ({ ...queue, retry }), [queue, retry])
}

/** What a run sees of the account store: its games and rows as they are now, each change of the games, and where its rows go. */
interface RunStore {
  games(): Games
  rows(): Rows
  /** Calls `listener` after each change of the games; returns the unsubscribe. */
  onGames(listener: () => void): () => void
  putRow(row: AnalysisRow): void
  setRows(rows: Rows): void
}

/** The store's games and rows outside React, for a run that outlives renders: set from the hook's effects, `read` by the run. */
function createFeed() {
  const listeners = new Set<() => void>()
  let games: Games = {}
  let rows: Rows = {}
  return {
    setGames(next: Games | null) {
      games = next ?? {}
      for (const listener of [...listeners]) listener()
    },
    setRows(next: Rows | null) {
      rows = next ?? {}
    },
    read: {
      games: () => games,
      rows: () => rows,
      onGames(listener: () => void) {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      },
    } satisfies Pick<RunStore, 'games' | 'rows' | 'onGames'>,
  }
}

/** Open while the tab is visible and no bot game is busy; `wait` resolves once it is (or the run is cancelled). */
interface Gate {
  readonly open: boolean
  /** How many times it has closed: a run that sees it move was away, and other tabs may have analysed meanwhile. */
  readonly closes: number
  set(open: boolean): void
  wait(signal: AbortSignal): Promise<void>
}

function createGate(): Gate {
  let open = false
  let closes = 0
  let waiters: (() => void)[] = []
  return {
    get open() {
      return open
    },
    get closes() {
      return closes
    },
    set(next) {
      if (open && !next) closes++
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

async function runQueue(userId: string, store: RunStore, gate: Gate, signal: AbortSignal, publish: (q: QueueState) => void): Promise<void> {
  let games = store.games()
  let rows = store.rows() // the run's own copy from here on: each row it writes or reads goes to the store too
  let closesAtRead = gate.closes // the gate's closes when the rows were last read: more since, and other tabs may have analysed
  const skipped = new Set<string>() // failed: they wait for games to be added, or the next start
  let status: QueueState['status'] = 'running'
  const pace = createPaceClock()
  const show = () => {
    const { done, total } = workList(games, rows)
    publish({ status, done, total, pace: pace.now() })
  }
  /** The games still to do, without the ones that failed. */
  const todo = (plan: WorkList): string[] => [...plan.recompute, ...plan.analyse].filter((id) => !skipped.has(id))
  /** The lanes at work and their queue, while there are any: games added meanwhile join it. */
  let atWork: { queue: WorkQueue; pool: Pool } | null = null
  let wake: (() => void) | null = null
  /** Resolves on the next change of the games (or when the run is cancelled). */
  const change = () =>
    new Promise<void>((resolve) => {
      wake = resolve
    })

  const unsubscribe = store.onGames(() => {
    const next = store.games()
    const delta = gamesDelta(games, next)
    rows = currentRows(rows, games, next)
    games = next
    if (delta.add.length > 0) skipped.clear()
    if (atWork && !atWork.pool.ended) {
      atWork.queue.remove(delta.drop)
      // In the order of all the work, newest first; not the games another tab has analysed meanwhile (their
      // rows were read after waiting for the lock).
      const order = workList(games, rows).analyse
      atWork.queue.add(delta.add.filter((id) => order.includes(id)), order)
      atWork.pool.topUp()
    }
    show()
    wake?.()
  })
  const stop = () => {
    unsubscribe()
    wake?.()
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    for (;;) {
      if (signal.aborted) return
      const plan = workList(games, rows)
      if (todo(plan).length === 0) {
        status = 'done'
        show()
        await change()
        continue
      }
      status = gate.open ? 'running' : 'paused'
      show()
      await gate.wait(signal)
      if (signal.aborted) return
      const outcome = await withLock(signal, () => {
        status = 'elsewhere'
        show()
      }, async (waited): Promise<LaneOutcome> => {
        // Hidden since the lock was asked for: nothing is read or loaded, and the rows are read on the return.
        if (!gate.open) return 'paused'
        status = 'running'
        // Another tab may have written rows while this one waited for the lock, or was hidden. A failed read
        // rejects: the queue shows as failed, and Retry starts it over.
        if (waited || gate.closes !== closesAtRead) {
          closesAtRead = gate.closes
          const read = await loadAnalysisRows(userId)
          rows = currentRows(read, {}, games) // not for a game that went meanwhile
          store.setRows(rows)
        }
        show()
        return work()
      })
      if (outcome === 'stopped') return
      if (outcome !== 'unavailable') continue
      // No engine: nothing more to try until the work itself changes.
      status = 'unavailable'
      show()
      const stuck = todo(workList(games, rows)).join()
      while (!signal.aborted && todo(workList(games, rows)).join() === stuck) await change()
    }
  } finally {
    signal.removeEventListener('abort', stop)
    unsubscribe()
  }

  /** One pass with the lock held: the recomputes, then the pool over the games to analyse as they are by then. */
  async function work(): Promise<LaneOutcome> {
    for (const id of workList(games, rows).recompute) {
      if (signal.aborted) return 'stopped'
      if (!gate.open) return 'paused'
      // The games may have changed during the writes before this one: only what still wants a recompute.
      if (skipped.has(id) || !workList(games, rows).recompute.includes(id)) continue
      try {
        const row = recomputeRow(rows[id], games[id], Date.now())
        await saveAnalysisRow(userId, row)
        keep(row)
      } catch {
        skipped.add(id)
      }
    }
    const queue = createWorkQueue(workList(games, rows).analyse.filter((id) => !skipped.has(id)))
    pace.resume()
    try {
      // Before loading any engine: a lock taken while hidden loads nothing.
      if (!gate.open) return 'paused'
      if (!engineSupported()) return 'unavailable'
      const pool = runPool(poolSize(navigator.hardwareConcurrency), queue, lane)
      atWork = { queue, pool }
      const outcome = combineOutcomes(await pool.done)
      // A game put back by a worker that never loaded, after the others had ended: it waits, so a run never
      // loops on a game it can't start.
      if (outcome === 'finished') for (const id of queue.drain()) skipped.add(id)
      return outcome
    } finally {
      atWork = null
      pace.pause()
    }

    /** A row written: the run's, and the store's, unless its game went meanwhile. */
    function keep(row: AnalysisRow) {
      if (signal.aborted || !games[row.id]) return
      rows = { ...rows, [row.id]: row }
      store.putRow(row)
      show()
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
          const gameId = id
          const game = games[gameId]
          if (!game) continue
          // The game as the store has it now, while it is still this game: null once it is gone or its moves changed (it is queued again).
          const current = (): GameSummary | null => {
            const now = games[gameId]
            return now && sameMoves(now.moves, game.moves) ? now : null
          }
          let analysed: Awaited<ReturnType<typeof analyseGame>>
          try {
            analysed = await analyseGame(engine, game.moves ?? [], cache, gate, signal, () => current() !== null)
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
          const now = current()
          if (analysed === 'gone' || now === null) continue // nothing is written for a game that went
          pace.finished()
          try {
            const row = analysisRow(id, now, analysed.evals, analysed.best, Date.now())
            await saveAnalysisRow(userId, row)
            keep(row)
          } catch {
            if (games[id]) skipped.add(id) // a failed write (or derivation): the engine is fine, the game waits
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

/**
 * Every position of the game in turn, through the cache; stops between positions when the gate closes, the run is
 * cancelled, or the game is no longer `wanted` (it went, or its moves changed).
 */
async function analyseGame(
  engine: BotEngine,
  moves: string[],
  cache: PositionCache,
  gate: Gate,
  signal: AbortSignal,
  wanted: () => boolean,
): Promise<{ evals: Evaluation[]; best: (string | null)[] } | 'paused' | 'stopped' | 'gone'> {
  const evals: Evaluation[] = []
  const best: (string | null)[] = []
  for (const fen of fensAlong(moves)) {
    if (signal.aborted) return 'stopped'
    if (!gate.open) return 'paused'
    if (!wanted()) return 'gone'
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

