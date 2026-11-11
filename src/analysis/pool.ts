/**
 * The analysis pool's pure half (game-analysis decisions, "Parallel workers"): how many engine workers run at
 * once, the one queue of games they share (newest first), how their lanes' outcomes add up, and the time left.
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
  empty(): boolean
}

export function createWorkQueue(ids: readonly string[]): WorkQueue {
  const waiting = [...ids]
  return {
    take: () => waiting.shift(),
    putBack: (id) => void waiting.unshift(id),
    empty: () => waiting.length === 0,
  }
}

/** Runs `size` lanes at once, each numbered from 0, and resolves with every lane's outcome. */
export function runLanes<T>(size: number, lane: (index: number) => Promise<T>): Promise<T[]> {
  return Promise.all(Array.from({ length: size }, (_, i) => lane(i)))
}

export type LaneOutcome = 'paused' | 'finished' | 'unavailable' | 'stopped'

/**
 * The run's outcome from its lanes' and whether games were `leftover` in the queue: a cancelled run is stopped; a
 * paused lane pauses the run (it starts again when the gate opens); a lane whose worker wouldn't load puts its
 * game back and ends, and the others take it. A game still left over then (no lane was there to take it) makes
 * the engine unavailable, as does every lane's failing, so a run never starts over on a game it can't start.
 */
export function combineOutcomes(outcomes: readonly LaneOutcome[], leftover: boolean): LaneOutcome {
  for (const o of ['stopped', 'paused'] as const) if (outcomes.includes(o)) return o
  if (leftover || !outcomes.includes('finished')) return 'unavailable'
  return 'finished'
}

/** Games the engine finished on this run and the active time they took (paused time left out). */
export interface Pace {
  games: number
  ms: number
}

/** Games to finish before the estimate shows: the first few include loading the workers. */
export const PACE_MIN_GAMES = 3

/** The time left for `remaining` games at the pace so far; null until `PACE_MIN_GAMES` have finished. */
export function remainingMs(pace: Pace, remaining: number): number | null {
  if (pace.games < PACE_MIN_GAMES) return null
  return Math.round((pace.ms / pace.games) * remaining)
}

/** "about 6 min left", "about 1 h 20 min left", "under a minute left". */
export function remainingText(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  if (minutes < 1) return 'under a minute left'
  if (minutes < 60) return `about ${minutes} min left`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `about ${h} h left` : `about ${h} h ${m} min left`
}
