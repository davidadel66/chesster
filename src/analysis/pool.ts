/**
 * The analysis pool's pure half (game-analysis decisions, "Parallel workers"): how many engine workers run at
 * once, the one queue of games they share (newest first), and how their lanes' outcomes add up.
 * Each lane is one Stockfish lite worker analysing whole games; `src/account/analysisQueue.ts` drives them.
 */

/** At most this many workers: four measured near-linear on an M3 Pro; more gained little and cost a core each. */
export const MAX_WORKERS = 4

/** Workers for a machine with `cores` logical cores: one core left for the page, between 1 and `MAX_WORKERS`. */
export function poolSize(cores: number | undefined): number {
  if (!cores || !Number.isFinite(cores)) return 1
  return Math.min(MAX_WORKERS, Math.max(1, Math.floor(cores) - 1))
}

/** The games waiting, shared by every lane: `take` the next newest; `putBack` one a lane couldn't start, first in line. */
export interface WorkQueue {
  take(): string | undefined
  putBack(id: string): void
  /** Takes every game still waiting. */
  drain(): string[]
}

export function createWorkQueue(ids: readonly string[]): WorkQueue {
  const waiting = [...ids]
  return {
    take: () => waiting.shift(),
    putBack: (id) => void waiting.unshift(id),
    drain: () => waiting.splice(0),
  }
}

/** Runs `size` lanes at once, each numbered from 0, and resolves with every lane's outcome. */
export function runLanes<T>(size: number, lane: (index: number) => Promise<T>): Promise<T[]> {
  return Promise.all(Array.from({ length: size }, (_, i) => lane(i)))
}

/** How a lane ended; 'idle': the queue was empty before it took a game. */
export type LaneOutcome = 'paused' | 'finished' | 'unavailable' | 'stopped' | 'idle'

/**
 * The run's outcome from its lanes': a cancelled run is stopped; a paused lane pauses the run (it starts again
 * when the gate opens); a lane whose worker wouldn't load puts its game back and ends, and the others take it, so
 * the engine is unavailable only when no lane finished a game (lanes that found nothing to take don't count). A
 * game put back after every other lane had ended waits for the queue's next start (`drain`).
 */
export function combineOutcomes(outcomes: readonly LaneOutcome[]): Exclude<LaneOutcome, 'idle'> {
  for (const o of ['stopped', 'paused', 'finished', 'unavailable'] as const) if (outcomes.includes(o)) return o
  return 'finished'
}
