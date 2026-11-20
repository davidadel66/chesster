import type { Rng } from '../drill'
import { isDue, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { bandLineKeys, learnerMoveKey } from '../tree/annotations'
import { oneTree } from '../tree/types'
import type { OpeningTree } from '../tree/types'
import { chapterOf, currentChapter } from './chapters'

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
  newAllowance: number // how many New moves this session may introduce: 10, then + 10 per "Learn 10 more"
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

/** How many New moves a session introduces, and how many more each "Learn 10 more" allows (CONTEXT.md "New"). */
export const NEW_PER_SESSION = 10

export function newSession(): PracticeSession {
  return {
    lineNo: 0,
    done: 0,
    clean: 0,
    introduced: [],
    newAllowance: NEW_PER_SESSION,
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

/** One line of the tree: its leaf, its weight (`pathShare`) and the keys of your moves along it, trunk included. */
export interface Line {
  leafId: string
  weight: number
  keys: string[]
}

/** Every childless node as a line, depth-first in `children` order. A root-only band is one line: the band line. */
export function linesOf(tree: OpeningTree): Line[] {
  const band = oneTree(tree)
  const bandLine = bandLineKeys(tree, band)
  const root = band.nodes[band.rootId]
  if (root.children.length === 0) return [{ leafId: band.rootId, weight: 1, keys: bandLine }]
  const out: Line[] = []
  const visit = (id: string, before: string[]) => {
    const node = band.nodes[id]
    const own = learnerMoveKey(band, node)
    const keys = own === null || before.includes(own) ? before : [...before, own]
    if (node.children.length === 0) out.push({ leafId: id, weight: node.pathShare, keys })
    for (const c of node.children) visit(c, keys)
  }
  for (const c of root.children) visit(c, bandLine)
  return out
}

/** `linesOf` per tree, so picking (once per line) replays the tree's moves only once. */
const linesCache = new WeakMap<OpeningTree, Line[]>()

function cachedLinesOf(tree: OpeningTree): Line[] {
  let lines = linesCache.get(tree)
  if (lines === undefined) linesCache.set(tree, (lines = linesOf(tree)))
  return lines
}

/** A line and how many of its moves count for the tier picking it (due, or New). */
interface Scored {
  line: Line
  count: number
}

/**
 * The line with the most (or fewest) counted moves, then the greatest weight; an exact tie is broken by one
 * `rng()` call, in line order. Lines skipped this session come after all others, the oldest skip first.
 * Null when there are none.
 */
function choose(scored: Scored[], order: 'most' | 'fewest', skipped: string[], rng: Rng): Line | null {
  if (scored.length === 0) return null
  const sign = order === 'most' ? -1 : 1
  const skipRank = (x: Scored) => skipped.indexOf(x.line.leafId) // -1: never skipped
  const cmp = (a: Scored, b: Scored) =>
    skipRank(a) - skipRank(b) || sign * (a.count - b.count) || b.line.weight - a.line.weight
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
 * - else, while this session has introduced fewer New moves than its allowance, the line of the current
 *   chapter (`currentChapter`) with the most New moves that fit the room left (none fits: the fewest);
 * - else, after "Review anyway", one weighted pick over the current chapter's lines (every line without one);
 * - else none (`leafId` null), and `stop` says why: 'cap' while the current chapter has New moves left,
 *   'chapter-done' while only other chapters have, else 'caught-up'.
 * Ties go to the heavier line, then one `rng()` call. A picked line starts with no slips.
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
      .map((line) => ({ line, count: line.keys.filter((k) => !s.settled.includes(k) && count(k)).length }))
      .filter((x) => x.count > 0)
  const due = counted((k) => isDue(progress, k, now))
  const group = s.lastLine === null ? null : chapterOf(tree, s.lastLine)
  const grouped = due.filter((x) => group !== null && chapterOf(tree, x.line.leafId) === group)
  let line = choose(grouped.length > 0 ? grouped : due, 'most', s.skipped, rng)
  const allNews = counted((k) => moveState(progress, k) === 'new')
  const news = allNews.filter((x) => inChapter(x.line))
  const room = s.newAllowance - s.introduced.length
  if (line === null && room > 0) {
    const fits = news.filter((x) => x.count <= room)
    line = choose(fits, 'most', s.skipped, rng) ?? choose(news, 'fewest', s.skipped, rng)
  }
  if (line === null && s.reviewAnyway) line = weighted(lines.filter(inChapter), rng)
  const leafId = line?.leafId ?? null
  if (leafId === null) {
    const stop: Stop = news.length > 0 ? 'cap' : allNews.length > 0 ? 'chapter-done' : 'caught-up'
    return { session: { ...s, stop, current: null }, leafId }
  }
  return { session: chooseLine(s, leafId), leafId }
}

/** Starts the line to `leafId` with no slips, as a pick does; Explore's "Practise this line" chooses it directly. */
export function chooseLine(s: PracticeSession, leafId: string): PracticeSession {
  return { ...s, lineNo: s.lineNo + 1, sinceRetry: s.sinceRetry + 1, stop: null, current: { leafId, slips: 0 }, lastLine: leafId }
}

/** "Learn 10 more": this session may introduce NEW_PER_SESSION more New moves. */
export function learnMore(s: PracticeSession): PracticeSession {
  return { ...s, newAllowance: s.newAllowance + NEW_PER_SESSION }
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
