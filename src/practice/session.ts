import type { Rng } from '../drill'
import { isDue, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { chapterOf, currentChapter } from './chapters'
import { cachedLinesOf } from './lines'
import type { Line } from './lines'

/**
 * A focused Practice session (design-v2 §4.3; progress spec "Practice line picking"): `pickLine` is the one
 * step rule that chooses a line from your progress. Lines are planned ahead by folding it (`./plan`, which
 * also brings a slipped line back); Punish picks one drill at a time and keeps the retry queue here. Every
 * function is pure.
 */
export interface PracticeSession {
  lineNo: number
  done: number
  clean: number
  introduced: string[] // keys of your moves first reviewed this session while New ("New this session")
  newAllowance: number // how many New moves this session may introduce: the daily goal, then + the goal per "Learn {goal} more"
  retry: string[] // Punish only: punish ids queued to come back (a slipped line comes back through `plan`)
  sinceRetry: number // drills started since the last retry was queued (retry served after ≥ 2)
  skipped: string[] // leaf ids skipped this session, oldest first: they go to the back of the line-up
  reviewAnyway: boolean // "Review anyway" was chosen: once nothing is due or New, lines come by weight
  stop: Stop | null // the last pick found no line, and why (Lines read theirs from `planEnd` instead)
  current: { leafId: string; slips: number } | null
  plan: PlanEntry[] // the session plan (CONTEXT.md): the lines this session drills, in order; in Punish, the punishes done and the one in hand
  settled: string[] // keys of your moves whose latest review this session was clean (ADR 0011)
  played: string[] // leaf ids of the lines completed this session, oldest first: what a fork is against
  lastLine: string | null // the leaf id of the line started last: due lines stay in its chapter while it has some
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
 * Why a pick found no line: 'cap', nothing is due and this session has introduced its allowance of New moves
 * though the current chapter has New moves left; 'chapter-done', nothing is due and the current chapter has no
 * New move left, though another chapter has; 'caught-up', nothing is due and no New move is left in the opening.
 */
export type Stop = 'cap' | 'chapter-done' | 'caught-up'

/** A slipped line (or punish) comes back once this many others have come since. */
export const RETRY_AFTER = 2

/**
 * A fresh session that may introduce `allowance` New moves: the daily goal (10/20/30/50) as the session starts,
 * so a first session can reach the goal (CONTEXT.md "New allowance"; ADR 0012 addendum).
 */
export function newSession(allowance: number): PracticeSession {
  return {
    lineNo: 0,
    done: 0,
    clean: 0,
    introduced: [],
    newAllowance: allowance,
    retry: [],
    sinceRetry: 0,
    skipped: [],
    reviewAnyway: false,
    stop: null,
    current: null,
    plan: [],
    settled: [],
    played: [],
    lastLine: null,
  }
}

export { linesOf } from './lines'
export type { Line } from './lines'

/**
 * A line, how many of its moves count for the tier picking it (due, or New) and, beside each counted move in
 * move order, how often its position is reached (`Line.shares`).
 */
interface Scored {
  line: Line
  count: number
  shares: number[]
}

type Order = (a: Scored, b: Scored) => number

/** The most counted moves first (the due tier), then the heavier line. */
const most: Order = (a, b) => b.count - a.count || b.line.weight - a.line.weight

/** The fewest counted moves first (no New line fits the room left), then the heavier line. */
const fewest: Order = (a, b) => a.count - b.count || b.line.weight - a.line.weight

/**
 * The main line first (the New tier; ADR 0012 addendum): the counted moves compared in move order, and at the
 * first whose share differs the more played one wins (a line whose moves run out first comes after); then the
 * most counted moves. Not the leaf's weight: that favours lines that end early.
 */
const mainLine: Order = (a, b) => {
  for (let i = 0; i < Math.max(a.shares.length, b.shares.length); i++) {
    const d = (b.shares[i] ?? -1) - (a.shares[i] ?? -1)
    if (d !== 0) return d
  }
  return b.count - a.count
}

/**
 * The first line by `order`; an exact tie is broken by one `rng()` call, in line order. Lines skipped this
 * session come after all others, the oldest skip first. Null when there are none.
 */
function choose(scored: Scored[], order: Order, skipped: string[], rng: Rng): Line | null {
  if (scored.length === 0) return null
  const skipRank = (x: Scored) => skipped.indexOf(x.line.leafId) // -1: never skipped
  const cmp = (a: Scored, b: Scored) => skipRank(a) - skipRank(b) || order(a, b)
  const top = scored.reduce((a, b) => (cmp(b, a) < 0 ? b : a))
  const tied = scored.filter((x) => cmp(x, top) === 0)
  if (tied.length === 1) return tied[0].line
  return tied[Math.min(tied.length - 1, Math.floor(rng() * tied.length))].line
}

/** One weighted pick among `lines` by `weight` (one `rng()` call, cumulative as in drill.ts). */
function weighted(lines: Line[], rng: Rng): Line {
  const total = lines.reduce((sum, l) => sum + l.weight, 0)
  const r = rng() * total
  let cumulative = 0
  for (const l of lines) {
    cumulative += l.weight
    if (cumulative > r) return l
  }
  return lines[lines.length - 1] // float rounding can leave none > r
}

/**
 * The next line, by your progress at `now` (progress spec "Practice line picking"; practice-chapters; the one
 * step rule that `planLines` folds). Settled moves count as neither due nor New (ADR 0011):
 * - the line with the most due moves, from any chapter, but while the chapter of the line started last
 *   (`lastLine`) has due lines, one of them: a session finishes one chapter's reviews before the next's;
 * - else, while this session has introduced fewer New moves than its allowance, among the lines of the current
 *   chapter (`currentChapter`) whose New moves fit the room left, the main line first: their New moves compared
 *   in move order, the more played one wins at the first difference, then the most New moves (none fits: the
 *   line with the fewest);
 * - else, after "Review anyway", one weighted pick over the current chapter's lines (every line without one);
 * - else none (`leafId` null), and `stop` says why: 'cap' while the current chapter has New moves left (or
 *   any chapter has, with no room left), 'chapter-done' while only other chapters have, else 'caught-up'.
 * Due and fewest ties go to the heavier line; a tie left goes to one `rng()` call. A picked line starts with no slips.
 */
export function pickLine(
  s: PracticeSession,
  tree: OpeningTree,
  progress: Progress,
  now: number,
  rng: Rng,
): { session: PracticeSession; leafId: string | null } {
  const lines = cachedLinesOf(tree)
  const chapter = currentChapter(tree, progress)
  const inChapter = (l: Line) => chapter === null || chapterOf(tree, l.leafId) === chapter
  const counted = (count: (key: string) => boolean): Scored[] =>
    lines
      .map((line) => {
        const shares = line.shares.filter((_, i) => !s.settled.includes(line.keys[i]) && count(line.keys[i]))
        return { line, count: shares.length, shares }
      })
      .filter((x) => x.count > 0)
  const due = counted((k) => isDue(progress, k, now))
  const group = s.lastLine === null ? null : chapterOf(tree, s.lastLine)
  // A skipped line does not hold its chapter's place: it waits behind every other due line, as before.
  const grouped = due.filter((x) => group !== null && chapterOf(tree, x.line.leafId) === group && !s.skipped.includes(x.line.leafId))
  let line = choose(grouped.length > 0 ? grouped : due, most, s.skipped, rng)
  const allNews = counted((k) => moveState(progress, k) === 'new')
  const news = allNews.filter((x) => inChapter(x.line))
  const room = s.newAllowance - s.introduced.length
  if (line === null && room > 0) {
    const fits = news.filter((x) => x.count <= room)
    line = choose(fits, mainLine, s.skipped, rng) ?? choose(news, fewest, s.skipped, rng)
  }
  if (line === null && s.reviewAnyway) line = weighted(lines.filter(inChapter), rng)
  const leafId = line?.leafId ?? null
  if (leafId === null) {
    // With no room left 'cap' comes first: "Next chapter" would only find the allowance used up.
    const stop: Stop = news.length > 0 || (allNews.length > 0 && room <= 0) ? 'cap' : allNews.length > 0 ? 'chapter-done' : 'caught-up'
    return { session: { ...s, stop, current: null }, leafId }
  }
  return { session: chooseLine(s, leafId), leafId }
}

/** Starts the line to `leafId` with no slips, as a pick does; Explore's "Practise this line" chooses it directly. */
export function chooseLine(s: PracticeSession, leafId: string): PracticeSession {
  return { ...s, lineNo: s.lineNo + 1, sinceRetry: s.sinceRetry + 1, stop: null, current: { leafId, slips: 0 }, lastLine: leafId }
}

/**
 * "Learn {goal} more": this session may introduce `goal` more New moves, the daily goal as it is now (a goal
 * changed since the session started counts from here; what the session already allowed stays).
 */
export function learnMore(s: PracticeSession, goal: number): PracticeSession {
  return { ...s, newAllowance: s.newAllowance + goal }
}

/**
 * "Review anyway": from now on, a session with nothing due or New to pick goes on by weight. It asks to play
 * moves again, so nothing stays settled.
 */
export function reviewAnyway(s: PracticeSession): PracticeSession {
  return { ...s, reviewAnyway: true, settled: [] }
}

/**
 * One review of your move `key`, clean or a slip, given the record before it: a New move counts toward "New
 * this session" (once), and the move is settled after a clean review, not after a slip.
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
 * `current`; the same state when there is none. Bringing a slipped one back is the caller's (the plan for
 * lines, `completeLine` for punishes).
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
 * Punish: the current drill is done (`finishLine`), and it is re-queued after a slip (once; a due retry leaves
 * the front of the queue first). The same state when there is no current drill.
 */
export function completeLine(s: PracticeSession): PracticeSession {
  const { current } = s
  if (current === null) return s
  const slipped = current.slips > 0
  let retry = s.retry[0] === current.leafId ? s.retry.slice(1) : s.retry
  if (slipped && !retry.includes(current.leafId)) retry = [...retry, current.leafId]
  return { ...finishLine(s), retry, sinceRetry: slipped ? 0 : s.sinceRetry }
}

/**
 * Drops the current line (or punish) and sends it to the back of the line-up (the end of `skipped`); the
 * counters and Punish's retry queue stay as they are. The same state when there is none.
 */
export function skipLine(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  const { leafId } = s.current
  return { ...s, skipped: [...s.skipped.filter((id) => id !== leafId), leafId], current: null }
}
