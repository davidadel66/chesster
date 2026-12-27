import type { Rng } from '../drill'
import { isDue, localDate, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'
import { chapterOf, currentChapter, subtreeLeaves } from './chapters'
import { cachedLinesOf } from './lines'
import type { Line } from './lines'

/**
 * A focused Practice session (ADR 0011, ADR 0012): `pickLine` is the one step rule that chooses a line from
 * your progress. Lines are planned ahead by folding it (`./plan`, which also brings a slipped line back).
 * A session covers all lines in the active chapter (or chosen subtree) without an arbitrary mid-chapter split.
 * Every function is pure.
 */
export interface PracticeSession {
  lineNo: number
  done: number
  clean: number
  introduced: string[] // keys of your moves first reviewed this session while New
  skipped: string[] // leaf ids skipped this session, oldest first: they go to the back of the line-up
  reviewAnyway: boolean // "Review anyway" was chosen: drills every unique line in the chapter/subtree once
  stop: Stop | null // the last pick found no line, and why (Lines read theirs from `planEnd` instead)
  current: { leafId: string; slips: number } | null
  plan: PlanEntry[] // the session plan (CONTEXT.md): all lines this session drills, in order
  settled: string[] // keys of your moves whose latest review this session was clean (ADR 0011)
  played: string[] // leaf ids of the lines completed this session, oldest first: what a fork is against
  lastLine: string | null // the leaf id of the line started last: due lines stay in its chapter while it has some
  scopeNodeId: string | null // optional branch node inside the chapter restricting practice to that subtree
}

/**
 * One line of the session plan. A line that came back after a slip is an extra entry, `retryOf` being the
 * index of the entry it retries (always earlier, so it never shifts).
 */
export interface PlanEntry {
  leafId: string
  state: 'next' | 'now' | 'clean' | 'slipped' | 'skipped'
  retryOf: number | null
}

/**
 * Why a pick found no line: 'chapter-done', nothing is due and the current chapter/subtree has no New move left,
 * though another chapter (or the rest of the chapter) has; 'caught-up', nothing is due and no New move is left
 * anywhere in the opening.
 */
export type Stop = 'chapter-done' | 'caught-up'

/** A slipped line comes back once this many others have come since. */
export const RETRY_AFTER = 2

/** Optional precomputed lookup tables passed by `planLines` / `planEnd` to avoid repeated allocations in loops. */
export interface PickOptions {
  /** Precomputed local YYYY-MM-DD date string for `now`. */
  today?: string
  /** Precomputed set of settled move keys. */
  settledSet?: ReadonlySet<string>
  /** Leaf ids already included in the active plan (used by `reviewAnyway` to plan each unique line once). */
  plannedLeaves?: ReadonlySet<string>
}

/** A fresh Practice session, optionally scoped to a subtree branch node (`scopeNodeId`). */
export function newSession(scopeNodeId: string | null = null): PracticeSession {
  return {
    lineNo: 0,
    done: 0,
    clean: 0,
    introduced: [],
    skipped: [],
    reviewAnyway: false,
    stop: null,
    current: null,
    plan: [],
    settled: [],
    played: [],
    lastLine: null,
    scopeNodeId,
  }
}

/** Restricts (or clears when null) the session to lines under `scopeNodeId`; turns off `reviewAnyway`. */
export function setScope(s: PracticeSession, scopeNodeId: string | null): PracticeSession {
  return { ...s, scopeNodeId, reviewAnyway: false }
}

export { linesOf } from './lines'
export type { Line } from './lines'

/**
 * A line, how many of its moves count for the tier picking it (due, New, or reviewAnyway) and, beside each
 * counted move in move order, how often its position is reached (`Line.shares`).
 */
interface Scored {
  line: Line
  count: number
  shares: number[]
}

type Order = (a: Scored, b: Scored) => number

/** The most counted moves first (the due tier), then the heavier line. */
const most: Order = (a, b) => b.count - a.count || b.line.weight - a.line.weight

/**
 * The main line first (ADR 0012 addendum): the counted moves compared in move order, and at the first whose
 * share differs the more played one wins (a line whose moves run out first comes after); then the most counted
 * moves; then the heavier line. Not the leaf's weight alone: that favours lines that end early.
 */
const mainLine: Order = (a, b) => {
  for (let i = 0; i < Math.max(a.shares.length, b.shares.length); i++) {
    const d = (b.shares[i] ?? -1) - (a.shares[i] ?? -1)
    if (d !== 0) return d
  }
  return b.count - a.count || b.line.weight - a.line.weight
}

/**
 * The first line by `order`; an exact tie is broken by one `rng()` call, in line order. Lines skipped this
 * session come after all others, the oldest skip first. Null when there are none.
 */
function choose(scored: Scored[], order: Order, skipped: ReadonlyMap<string, number>, rng: Rng): Line | null {
  if (scored.length === 0) return null
  const skipRank = (x: Scored) => skipped.get(x.line.leafId) ?? -1 // -1: never skipped
  const cmp = (a: Scored, b: Scored) => skipRank(a) - skipRank(b) || order(a, b)
  const top = scored.reduce((a, b) => (cmp(b, a) < 0 ? b : a))
  const tied = scored.filter((x) => cmp(x, top) === 0)
  if (tied.length === 1) return tied[0].line
  return tied[Math.min(tied.length - 1, Math.floor(rng() * tied.length))].line
}

/**
 * The next line, by your progress at `now` (the one step rule that `planLines` folds). Settled moves count as
 * neither due nor New (ADR 0011):
 * - the line with the most due moves: from any chapter (grouped by `lastLine`'s chapter while it has due lines),
 *   or restricted to `scopeNodeId` when a subtree scope is active;
 * - else, all New lines of the current chapter (or `scopeNodeId` subtree), the main line first: their New moves
 *   compared in move order, the more played one winning at the first difference, then the most New moves (no
 *   mid-chapter New allowance cap);
 * - else, after "Review anyway", each unique line in the current chapter (or `scopeNodeId` subtree) not yet in
 *   `opts.plannedLeaves`, deterministically in main-line order (so a Review anyway pass visits every line once
 *   and terminates cleanly);
 * - else none (`leafId` null), and `stop` says why: 'chapter-done' while other chapters (or lines outside the
 *   active subtree) still have New moves, else 'caught-up'.
 * A picked line starts with no slips.
 */
export function pickLine(
  s: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
  opts?: PickOptions,
): { session: PracticeSession; leafId: string | null } {
  const lines = cachedLinesOf(tree)
  const band = oneTree(tree)
  const chapter = currentChapter(tree, progress)
  const scope = s.scopeNodeId !== null && Object.hasOwn(band.nodes, s.scopeNodeId) ? subtreeLeaves(tree, s.scopeNodeId) : null
  const inScope = (l: Line) => (scope !== null ? scope.has(l.leafId) : chapter === null || chapterOf(tree, l.leafId) === chapter)
  const today = opts?.today ?? localDate(now)
  const settled = opts?.settledSet ?? new Set(s.settled)
  const skipped = new Map<string, number>()
  for (let i = 0; i < s.skipped.length; i++) skipped.set(s.skipped[i], i)

  const counted = (pool: readonly Line[], pred: (key: string) => boolean): Scored[] => {
    const out: Scored[] = []
    for (const line of pool) {
      const shares: number[] = []
      for (let i = 0; i < line.keys.length; i++) {
        const key = line.keys[i]
        if (!settled.has(key) && pred(key)) shares.push(line.shares[i])
      }
      if (shares.length > 0) out.push({ line, count: shares.length, shares })
    }
    return out
  }

  const duePool = scope !== null ? lines.filter(inScope) : lines
  const due = counted(duePool, (k) => isDue(progress, k, now, today))
  const group = s.lastLine === null ? null : chapterOf(tree, s.lastLine)
  // A skipped line does not hold its chapter's place: it waits behind every other due line, as before.
  const grouped =
    group === null ? [] : due.filter((x) => chapterOf(tree, x.line.leafId) === group && !skipped.has(x.line.leafId))
  let line = choose(grouped.length > 0 ? grouped : due, most, skipped, rng)

  const allNews = counted(lines, (k) => moveState(progress, k) === 'new')
  const news = allNews.filter((x) => inScope(x.line))
  if (line === null && news.length > 0) {
    line = choose(news, mainLine, skipped, rng)
  }

  if (line === null && s.reviewAnyway) {
    const planned = opts?.plannedLeaves
    const candidates: Scored[] = []
    for (const l of lines) {
      if (!inScope(l) || planned?.has(l.leafId)) continue
      let unsettled = 0
      for (let i = 0; i < l.keys.length; i++) {
        if (!settled.has(l.keys[i])) unsettled++
      }
      // Match nextPlanned's playability rule: skip transposition leaves whose moves are already 100% settled
      // (while preserving synthetic 0-key leaves not yet planned).
      if (l.keys.length > 0 && unsettled === 0) continue
      candidates.push({ line: l, count: unsettled, shares: l.shares })
    }
    line = choose(candidates, mainLine, skipped, rng)
  }

  const leafId = line?.leafId ?? null
  if (leafId === null) {
    const stop: Stop = allNews.length > 0 ? 'chapter-done' : 'caught-up'
    return { session: { ...s, stop, current: null }, leafId }
  }
  return { session: chooseLine(s, leafId), leafId }
}

/** Starts the line to `leafId` with no slips, as a pick does; Explore's "Practise this line" chooses it directly. */
export function chooseLine(s: PracticeSession, leafId: string): PracticeSession {
  return { ...s, lineNo: s.lineNo + 1, stop: null, current: { leafId, slips: 0 }, lastLine: leafId }
}

/**
 * "Review anyway": from now on, a session with nothing due or New to pick drills every line in the active
 * chapter (or subtree) once. It asks to play moves again, so nothing stays settled.
 */
export function reviewAnyway(s: PracticeSession): PracticeSession {
  return { ...s, reviewAnyway: true, settled: [] }
}

/**
 * One review of your move `key`, clean or a slip, given the record before it: a New move counts toward
 * `introduced` (once), and the move is settled after a clean review, not after a slip.
 */
export function noteReview(s: PracticeSession, progress: Progress, key: string, clean: boolean): PracticeSession {
  const isNew = moveState(progress, key) === 'new' && !s.introduced.includes(key)
  if (!isNew && s.settled.includes(key) === clean) return s
  const others = s.settled.filter((k) => k !== key)
  return {
    ...s,
    introduced: isNew ? [...s.introduced, key] : s.introduced,
    settled: clean ? [...others, key] : others,
  }
}

/** One more slip on the current line; the same state when there is none. */
export function recordSlip(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  return { ...s, current: { ...s.current, slips: s.current.slips + 1 } }
}

/**
 * The current line is done: counts it (clean when slip-free) and takes it off the skipped list. Clears
 * `current`; the same state when there is none.
 */
export function finishLine(s: PracticeSession): PracticeSession {
  const { current } = s
  if (current === null) return s
  return {
    ...s,
    done: s.done + 1,
    clean: current.slips > 0 ? s.clean : s.clean + 1,
    skipped: s.skipped.filter((id) => id !== current.leafId),
    current: null,
  }
}

/**
 * Drops the current line and sends it to the back of the line-up (the end of `skipped`); counters stay as they
 * are. The same state when there is none.
 */
export function skipLine(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  const { leafId } = s.current
  return { ...s, skipped: [...s.skipped.filter((id) => id !== leafId), leafId], current: null }
}
