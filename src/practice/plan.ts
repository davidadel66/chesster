import type { Rng } from '../drill'
import { localDate } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { bandLineKeys } from '../tree/annotations'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'
import { cachedLinesOf } from './lines'
import { RETRY_AFTER, chooseLine, finishLine, pickLine, skipLine } from './session'
import type { PlanEntry, PracticeSession, Stop } from './session'

/**
 * The session plan (CONTEXT.md): all lines a session drills, known in advance, covering the entire current
 * chapter (or chosen subtree) without an arbitrary mid-chapter cap. `planLines` folds the step rule `pickLine`;
 * the rest moves through the plan, which needs neither `rng` nor the time. Every function is pure.
 */

/** Cached per-tree map of leafId -> keys of your moves on that line, plus shared band-line keys. */
const keysCache = new WeakMap<OpeningTree, { byLeaf: Map<string, string[]>; shared: ReadonlySet<string> }>()

function treeKeys(tree: OpeningTree) {
  let hit = keysCache.get(tree)
  if (hit === undefined) {
    const byLeaf = new Map(cachedLinesOf(tree).map((l) => [l.leafId, l.keys]))
    const shared = new Set(bandLineKeys(tree, oneTree(tree)))
    hit = { byLeaf, shared }
    keysCache.set(tree, hit)
  }
  return hit
}

function keysOf(tree: OpeningTree, leafId: string): string[] {
  return treeKeys(tree).byLeaf.get(leafId) ?? []
}

/**
 * Unsettles a leaf's keys when all of its moves are already settled (e.g. clicking an already-clean line in
 * the chapter tree): drops its chapter-specific keys so the shared trunk still replays fast, or all keys if
 * the line has none beyond the band line.
 */
function ensurePlayable(settled: string[], tree: OpeningTree, leafId: string): string[] {
  const keys = keysOf(tree, leafId)
  if (keys.length === 0 || keys.some((k) => !settled.includes(k))) return settled
  const { shared } = treeKeys(tree)
  const chapterOwn = keys.filter((k) => !shared.has(k))
  const toUnsettle = new Set(chapterOwn.length > 0 ? chapterOwn : keys)
  return settled.filter((k) => !toUnsettle.has(k))
}

/**
 * All lines of `session` for the current chapter (or `session.scopeNodeId` subtree): `pickLine` folded over a
 * simulated session in which each line picked is then played clean (its moves settled). A requested line
 * (`first`) comes first and the fold goes on after it. Uses precomputed `today` and `Set`s for O(1) lookups so
 * even 65-line chapters plan in under 2ms.
 */
export function planLines(
  session: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
  first?: string,
): PlanEntry[] {
  const lines = cachedLinesOf(tree)
  const maxLines = lines.length
  const plan: PlanEntry[] = []
  const today = localDate(now)
  const settledSet = new Set(session.settled)
  const plannedLeaves = new Set<string>()
  let sim: PracticeSession = session

  const playClean = (leafId: string) => {
    plan.push({ leafId, state: 'next', retryOf: null })
    plannedLeaves.add(leafId)
    for (const key of keysOf(tree, leafId)) settledSet.add(key)
    const skipped = sim.skipped.length > 0 ? sim.skipped.filter((id) => id !== leafId) : sim.skipped
    sim = { ...sim, lastLine: leafId, current: null, skipped }
  }

  if (first !== undefined) {
    sim = chooseLine(sim, first)
    playClean(first)
  }

  while (plan.length < maxLines) {
    const next = pickLine(sim, tree, progress, now, rng, { today, settledSet, plannedLeaves })
    if (next.leafId === null) break
    sim = next.session
    playClean(next.leafId)
  }

  return plan
}

/** Options for `startPlan`: an explicit starting leaf and/or an updated subtree scope. */
export interface StartPlanOptions {
  first?: string
  scopeNodeId?: string | null
}

/**
 * A new plan for `session` (the start of Practice, chapter/subtree switch, "Keep going", "Review anyway"),
 * started on its first line. The session itself goes on: its settled moves and counters stay.
 */
export function startPlan(
  session: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
  firstOrOptions?: string | StartPlanOptions,
): PracticeSession {
  const first = typeof firstOrOptions === 'string' ? firstOrOptions : firstOrOptions?.first
  const scopeNodeId =
    typeof firstOrOptions === 'object' && firstOrOptions !== null && 'scopeNodeId' in firstOrOptions
      ? (firstOrOptions.scopeNodeId ?? null)
      : session.scopeNodeId
  // After "Review anyway" every plan is a request to play moves again, so none stays settled (ADR 0011).
  let settled = session.reviewAnyway ? [] : session.settled
  if (first !== undefined) settled = ensurePlayable(settled, tree, first)
  const from: PracticeSession = { ...session, scopeNodeId, settled }
  return nextPlanned({ ...from, current: null, plan: planLines(from, tree, progress, now, rng, first) }, tree)
}

/**
 * Jumps directly to `leafId` within the running session (e.g. clicking any leaf in the chapter tree or map),
 * even if that line was already learned or completed earlier in the session. Any previously active line reverts
 * to `'next'` so it stays queued in the plan.
 */
export function focusPlannedLine(session: PracticeSession, tree: OpeningTree, leafId: string): PracticeSession {
  const band = oneTree(tree)
  if (!Object.hasOwn(band.nodes, leafId) || band.nodes[leafId].children.length > 0) return session
  if (session.current?.leafId === leafId) return session

  // Revert any active 'now' entry to 'next', except an unfinished ad-hoc replay of an already-completed line
  // (retryOf === null with another clean/slipped entry for that leaf), which is dropped to avoid ghost duplicates.
  const plan: PlanEntry[] = []
  for (let i = 0; i < session.plan.length; i++) {
    const e = session.plan[i]
    if (e.state !== 'now') {
      plan.push(e)
      continue
    }
    const isAdHocReplay =
      e.retryOf === null &&
      session.plan.some((other, j) => j !== i && other.leafId === e.leafId && (other.state === 'clean' || other.state === 'slipped'))
    if (!isAdHocReplay) plan.push({ ...e, state: 'next' })
  }

  const existingNext = plan.findIndex((e) => e.state === 'next' && e.leafId === leafId)
  if (existingNext !== -1) {
    plan[existingNext] = { ...plan[existingNext], state: 'now' }
  } else {
    // Always insert strictly after every completed/slipped/skipped entry so the new 'now' entry is the latest
    // entry for `leafId` (for planRows / planScore) and never shifts earlier indices referenced by `retryOf`.
    const at = plan.findLastIndex((e) => e.state !== 'next') + 1
    plan.splice(at, 0, { leafId, state: 'now', retryOf: null })
  }
  const settled = ensurePlayable(session.settled, tree, leafId)
  return { ...chooseLine(session, leafId), plan, settled }
}

/** Whether the line to `leafId` still has a move for you to play by hand (a line the tree lacks counts as one). */
function toPlay(tree: OpeningTree, leafId: string, settled: ReadonlySet<string>): boolean {
  const keys = keysOf(tree, leafId)
  return keys.length === 0 || keys.some((k) => !settled.has(k))
}

/**
 * Starts the plan's next line, as a pick would; with none to come, no line is in hand (see `planEnd`). An
 * entry whose moves of yours are all settled when its turn comes is dropped: it would play entirely by itself
 * (a line back after a slip whose slipped moves were since played clean in another line).
 */
export function nextPlanned(s: PracticeSession, tree: OpeningTree): PracticeSession {
  const settled = new Set(s.settled)
  const left = (e: PlanEntry) => e.state !== 'next' || toPlay(tree, e.leafId, settled)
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
 * Null while a line is in hand or one is still to come (an entry `nextPlanned` would drop is not). After that,
 * the step rule on the session as it is: 'more' when it finds a line, else its stop ('chapter-done' or
 * 'caught-up'). In `reviewAnyway`, lines already played clean/slipped in this plan count as done so completing
 * a Review anyway pass ends with 'chapter-done' or 'caught-up' rather than looping endlessly.
 */
export function planEnd(s: PracticeSession, tree: OpeningTree, progress: Progress, now: number): PlanEnd | null {
  const settledSet = new Set(s.settled)
  if (s.current !== null || s.plan.some((e) => e.state === 'next' && toPlay(tree, e.leafId, settledSet))) return null
  const today = localDate(now)
  const plannedLeaves = s.reviewAnyway
    ? new Set(s.plan.filter((e) => e.state === 'clean' || e.state === 'slipped').map((e) => e.leafId))
    : undefined
  const { session, leafId } = pickLine(s, tree, progress, now, () => 0, { today, settledSet, plannedLeaves })
  return leafId === null ? session.stop : 'more'
}

/**
 * "Session done · {clean} of {lines} clean": the lines played in this plan, each once and by its latest
 * state, so a line that slipped and then came back clean is clean. Skipped lines are not counted.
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
