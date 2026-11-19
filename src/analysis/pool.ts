/**
 * The analysis pool's pure half (game-analysis decisions, "Parallel workers"): how many engine workers run at
 * once, the one queue of games they share (newest first, games joining and leaving it while they work), and how
 * their lanes' outcomes add up.
 * Each lane is one Stockfish lite worker analysing whole games; `src/account/analysisQueue.ts` drives them.
 */

/** At most this many workers: four measured near-linear on an M3 Pro; more gained little and cost a core each. */
export const MAX_WORKERS = 4

/** Workers for a machine with `cores` logical cores: one core left for the page, between 1 and `MAX_WORKERS`. */
export function poolSize(cores: number | undefined): number {
  if (!cores || !Number.isFinite(cores)) return 1
  return Math.min(MAX_WORKERS, Math.max(1, Math.floor(cores) - 1))
}

/**
 * The games waiting, shared by every lane: `take` the next newest; `putBack` one a lane couldn't start, first in
 * line. Games arriving while the lanes work join the line where the order of them all puts them (`add`: newest
 * first, so ahead of the older ones waiting); games gone leave (`remove`).
 */
export interface WorkQueue {
  /** How many games wait. */
  readonly size: number
  take(): string | undefined
  putBack(id: string): void
  /** Takes every game still waiting. */
  drain(): string[]
  /** Adds these games (none twice) and lines everything waiting up as in `order`; a waiting game `order` leaves out stays first. */
  add(ids: readonly string[], order: readonly string[]): void
  remove(ids: readonly string[]): void
}

export function createWorkQueue(ids: readonly string[]): WorkQueue {
  let waiting = [...ids]
  return {
    get size() {
      return waiting.length
    },
    take: () => waiting.shift(),
    putBack: (id) => void waiting.unshift(id),
    drain: () => waiting.splice(0),
    add: (added, order) => {
      const all = new Set([...waiting, ...added])
      waiting = [...waiting.filter((id) => !order.includes(id)), ...order.filter((id) => all.has(id))]
    },
    remove: (gone) => {
      waiting = waiting.filter((id) => !gone.includes(id))
    },
  }
}

/**
 * The lanes at work on one queue: `done` resolves with every lane's outcome once the last has ended (`ended`, set
 * in that same moment: a game added after it is the next run's). `topUp` starts lanes for games added meanwhile.
 */
export interface Pool {
  readonly done: Promise<LaneOutcome[]>
  readonly ended: boolean
  topUp(): void
}

/**
 * Runs lanes over `queue`, at most `size` at once and never more than there are games waiting (a lane takes its
 * first game as it starts). After games were added, `topUp` starts lanes for them, unless the pool has ended or
 * is winding down (a lane paused, was stopped, or had no engine: the run decides what comes next).
 */
export function runPool(size: number, queue: WorkQueue, lane: () => Promise<LaneOutcome>): Pool {
  const outcomes: LaneOutcome[] = []
  let alive = 0
  let ended = false
  let resolve!: (outcomes: LaneOutcome[]) => void
  let reject!: (reason: unknown) => void
  const done = new Promise<LaneOutcome[]>((res, rej) => {
    resolve = res
    reject = rej
  })
  const end = () => {
    ended = true
    resolve(outcomes)
  }
  const topUp = () => {
    if (ended || outcomes.some((o) => o !== 'finished' && o !== 'idle')) return
    while (alive < size && queue.size > 0) {
      const waiting = queue.size
      alive++
      lane().then((outcome) => {
        outcomes.push(outcome)
        if (--alive === 0) end()
      }, reject)
      if (queue.size === waiting) break // a lane that took nothing yet: no lane a game it didn't take
    }
  }
  topUp()
  if (alive === 0) end()
  return {
    done,
    get ended() {
      return ended
    },
    topUp,
  }
}

/** How a lane ended; 'idle': the queue was empty before it took a game. */
export type LaneOutcome = 'paused' | 'finished' | 'unavailable' | 'stopped' | 'idle'

/**
 * The run's outcome from its lanes': a cancelled run is stopped; a paused lane pauses the run (it starts again
 * when the gate opens); a lane whose worker wouldn't load puts its game back and ends, and the others take it, so
 * the engine is unavailable only when no lane finished a game (lanes that found nothing to take don't count). A
 * game put back after every other lane had ended waits until games are added (`drain`).
 */
export function combineOutcomes(outcomes: readonly LaneOutcome[]): Exclude<LaneOutcome, 'idle'> {
  for (const o of ['stopped', 'paused', 'finished', 'unavailable'] as const) if (outcomes.includes(o)) return o
  return 'finished'
}
