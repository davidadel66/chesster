import type { Rng } from '../drill'
import type { Progress } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { RETRY_AFTER, chooseLine, finishLine, linesOf, noteReview, pickLine, skipLine } from './session'
import type { PlanEntry, PracticeSession, Stop } from './session'

/**
 * The session plan (practice-fork spec "5. The session plan"; CONTEXT.md): the lines a session drills, known
 * in advance. `planLines` folds the step rule `pickLine`; the rest moves through the plan, which needs neither
 * `rng` nor the time. Every function is pure.
 */

/** How many lines one plan holds; lines that come back after a slip are extra. */
export const PLAN_LINES = 8

/** `linesOf` per tree: the keys of your moves on each line. */
const keysCache = new WeakMap<OpeningTree, Map<string, string[]>>()

function keysOf(tree: OpeningTree, leafId: string): string[] {
  let keys = keysCache.get(tree)
  if (keys === undefined) keysCache.set(tree, (keys = new Map(linesOf(tree).map((l) => [l.leafId, l.keys]))))
  return keys.get(leafId) ?? []
}

/**
 * The next lines of `session`, at most `PLAN_LINES`: `pickLine` folded over a copy of the session in which
 * each line picked is then played clean (its moves settled, its New moves counted against the allowance).
 * A requested line (`first`) comes first and the fold goes on after it. It makes the `rng` calls of those
 * picks and no others.
 */
export function planLines(
  session: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
  first?: string,
): PlanEntry[] {
  const plan: PlanEntry[] = []
  let sim = session
  const playClean = (leafId: string) => {
    plan.push({ leafId, state: 'next', retryOf: null })
    for (const key of keysOf(tree, leafId)) sim = noteReview(sim, progress, key, true)
    sim = finishLine(sim)
  }
  if (first !== undefined) {
    sim = chooseLine(sim, first)
    playClean(first)
  }
  while (plan.length < PLAN_LINES) {
    const next = pickLine(sim, tree, progress, now, rng)
    if (next.leafId === null) break
    sim = next.session
    playClean(next.leafId)
  }
  return plan
}

/**
 * A new plan for `session` (the start of Practice, "Keep going", "Learn {goal} more", "Review anyway"), started on
 * its first line. The session itself goes on: its settled moves, allowance and counters stay.
 */
export function startPlan(
  session: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
  first?: string,
): PracticeSession {
  // After "Review anyway" every plan is a request to play moves again, so none stays settled (ADR 0011).
  const from = session.reviewAnyway ? { ...session, settled: [] } : session
  return nextPlanned({ ...from, current: null, plan: planLines(from, tree, progress, now, rng, first) }, tree)
}

/** Whether the line to `leafId` still has a move for you to play by hand (a line the tree lacks counts as one). */
function toPlay(tree: OpeningTree, leafId: string, settled: string[]): boolean {
  const keys = keysOf(tree, leafId)
  return keys.length === 0 || keys.some((k) => !settled.includes(k))
}

/**
 * Starts the plan's next line, as a pick would; with none to come, no line is in hand (see `planEnd`). An
 * entry whose moves of yours are all settled when its turn comes is dropped: it would play entirely by itself
 * (a line back after a slip whose slipped moves were since played clean in another line).
 */
export function nextPlanned(s: PracticeSession, tree: OpeningTree): PracticeSession {
  const left = (e: PlanEntry) => e.state !== 'next' || toPlay(tree, e.leafId, s.settled)
  const i = s.plan.findIndex((e) => e.state === 'next' && left(e))
  // Entries dropped come before any retry that points at them (`retryOf` names a played entry), so no index shifts.
  const plan = s.plan.filter((e, j) => left(e) || (i !== -1 && j > i))
  if (i === -1) return s.current === null && plan.length === s.plan.length ? s : { ...s, plan, current: null }
  const at = plan.indexOf(s.plan[i])
  return { ...chooseLine(s, plan[at].leafId), plan: plan.map((e, j) => (j === at ? { ...e, state: 'now' } : e)) }
}

/** The plan with its line in hand (the 'now' entry) marked `state`; -1 as the index when there is none. */
function mark(plan: PlanEntry[], state: PlanEntry['state']): { plan: PlanEntry[]; at: number } {
  const at = plan.findIndex((e) => e.state === 'now')
  return { plan: plan.map((e, i) => (i === at ? { ...e, state } : e)), at }
}

/**
 * The line in hand is done: its entry becomes clean or slipped and the session counts it (`finishLine`).
 * After a slip the line comes back as one more entry after the next two (at the end when fewer remain),
 * unless one is already waiting for it. The same state when no line is in hand.
 */
export function completePlanned(s: PracticeSession): PracticeSession {
  const { current } = s
  if (current === null) return s
  const slipped = current.slips > 0
  const { plan, at } = mark(s.plan, slipped ? 'slipped' : 'clean')
  const waiting = plan.some((e) => e.state === 'next' && e.retryOf !== null && e.leafId === current.leafId)
  if (slipped && at !== -1 && !waiting) {
    plan.splice(Math.min(plan.length, at + 1 + RETRY_AFTER), 0, { leafId: current.leafId, state: 'next', retryOf: at })
  }
  return { ...finishLine(s), plan, played: [...s.played, current.leafId] }
}

/** Skip: the entry of the line in hand becomes skipped and the line goes last in later picks (`skipLine`). */
export function skipPlanned(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  return { ...skipLine(s), plan: mark(s.plan, 'skipped').plan }
}

/** What follows a finished plan: more lines ("Keep going"), or one of the stops. */
export type PlanEnd = 'more' | Stop

/**
 * Null while a line is in hand or one is still to come (an entry `nextPlanned` would drop is not). After that, the step rule on the session as it is:
 * 'more' when it finds a line, else its stop ('cap' while New moves remain, else 'caught-up'). An empty first
 * plan ends at once. Only whether a line is found matters, so no `rng` is needed.
 */
export function planEnd(s: PracticeSession, tree: OpeningTree, progress: Progress, now: number): PlanEnd | null {
  if (s.current !== null || s.plan.some((e) => e.state === 'next' && toPlay(tree, e.leafId, s.settled))) return null
  const { session, leafId } = pickLine(s, tree, progress, now, () => 0)
  return leafId === null ? session.stop : 'more'
}

/**
 * "Session done · {clean} of {lines} clean": the lines played in this plan, each once and by its latest
 * state, so a line that slipped and then came back clean is clean. Skipped lines are not counted. (After
 * "Review anyway" the weighted picks may plan a line twice; it is still one line here.)
 */
export function planScore(plan: PlanEntry[]): { clean: number; lines: number } {
  const latest = new Map<string, boolean>()
  for (const e of plan) if (e.state === 'clean' || e.state === 'slipped') latest.set(e.leafId, e.state === 'clean')
  return { clean: [...latest.values()].filter(Boolean).length, lines: latest.size }
}

/** One row of the session list (`planRows`). */
export interface PlanRow {
  leafId: string
  state: PlanEntry['state']
  /** Its retry, after a slip, is still to play or in hand. */
  again: boolean
}

/**
 * The session list's rows (practice-fork spec §8): one per line, in the order first planned, each with its
 * latest state. A line that came back after a slip does not add a row: it shows slipped until its turn comes
 * again, then now, then how that went. `again` while its retry is still to play or in hand.
 */
export function planRows(plan: PlanEntry[]): PlanRow[] {
  const rows = new Map<string, PlanRow>()
  for (const e of plan) {
    const row = rows.get(e.leafId) ?? { leafId: e.leafId, state: e.state, again: false }
    if (e.state !== 'next') row.state = e.state
    if (e.retryOf !== null) row.again = e.state === 'next' || e.state === 'now'
    rows.set(e.leafId, row)
  }
  return [...rows.values()]
}
