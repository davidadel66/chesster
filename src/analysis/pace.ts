/**
 * The analysis's pace and the time left (game-analysis decisions, "Analysis speed and progress"): the games the
 * engine finished on this start and the active time they took (the clock stops while paused), projected over the
 * games still waiting once a few have finished.
 */

/** Games the engine finished on this start and the active time they took (paused time left out). */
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

/** The clock behind a `Pace`: `resume` and `pause` around the engine's work, `finished` per game, `now()` to read it. */
export function createPaceClock(clock: () => number = Date.now) {
  let games = 0
  let ms = 0
  let since: number | null = null
  return {
    resume: () => void (since ??= clock()),
    pause: () => {
      if (since !== null) ms += clock() - since
      since = null
    },
    finished: () => void games++,
    now: (): Pace => ({ games, ms: ms + (since === null ? 0 : clock() - since) }),
  }
}
