import type { Rng } from '../drill'
import type { BandId } from '../openings'
import { isDue, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { bandLineKeys, learnerMoveKey } from '../tree/annotations'
import type { BandTree, OpeningTree } from '../tree/types'

/**
 * A focused Practice session (design-v2 §4.3; progress spec "Practice line picking"): whole lines picked up
 * front from your progress, and a retry queue that brings a slipped line back after two others. Every
 * function is pure.
 */
export interface PracticeSession {
  bandId: BandId
  lineNo: number
  done: number
  clean: number
  introduced: string[] // keys of your moves first reviewed this session while New ("New this session")
  newAllowance: number // how many New moves this session may introduce: 10, then + 10 per "Learn 10 more"
  retry: string[] // leaf ids queued to come back
  sinceRetry: number // lines started since the last retry was queued (retry served after ≥ 2)
  skipped: string[] // leaf ids skipped this session, oldest first: they go to the back of the line-up
  reviewAnyway: boolean // "Review anyway" was chosen: once nothing is due or New, lines come by weight
  stop: Stop | null // the last pick found no line, and why
  current: { leafId: string; slips: number } | null
}

/**
 * Why a pick found no line: 'cap', nothing is due and this session has introduced its allowance of New moves
 * though New moves remain; 'caught-up', nothing is due and no New move is left at this level.
 */
export type Stop = 'cap' | 'caught-up'

/** A retry is served once this many other lines have started since it was queued. */
const RETRY_AFTER = 2

/** How many New moves a session introduces, and how many more each "Learn 10 more" allows (CONTEXT.md "New"). */
export const NEW_PER_SESSION = 10

export function newSession(bandId: BandId): PracticeSession {
  return {
    bandId,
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
  }
}

/** One line of a level: its leaf, its weight (`pathShare`) and the keys of your moves along it, trunk included. */
export interface Line {
  leafId: string
  weight: number
  keys: string[]
}

/** Every childless node as a line, depth-first in `children` order. A root-only band is one line: the band line. */
export function linesOf(tree: OpeningTree, band: BandTree): Line[] {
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

/** `linesOf` per tree and band, so picking (once per line) replays each level's moves only once. */
const linesCache = new WeakMap<OpeningTree, WeakMap<BandTree, Line[]>>()

function cachedLinesOf(tree: OpeningTree, band: BandTree): Line[] {
  let byBand = linesCache.get(tree)
  if (byBand === undefined) linesCache.set(tree, (byBand = new WeakMap()))
  let lines = byBand.get(band)
  if (lines === undefined) byBand.set(band, (lines = linesOf(tree, band)))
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
 * The next line, by your progress at `now` (progress spec "Practice line picking"):
 * - the oldest retry, once two other lines have started since it was queued (no `rng` call);
 * - else the line with the most due moves (lines in the retry queue wait for it, here and for New moves);
 * - else, while this session has introduced fewer New moves than its allowance, the line with the most New
 *   moves that fit the room left (none fits: the fewest);
 * - else, after "Review anyway", one weighted pick over every line;
 * - else a waiting retry, early;
 * - else none (`leafId` null), and `stop` says why: 'cap' while New moves remain, else 'caught-up'.
 * Ties go to the heavier line, then one `rng()` call. A picked line starts with no slips.
 */
export function pickLine(
  s: PracticeSession,
  tree: OpeningTree,
  band: BandTree,
  progress: Progress,
  now: number,
  rng: Rng,
): { session: PracticeSession; leafId: string | null } {
  let leafId: string | null = null
  let newLeft = false
  if (s.retry.length > 0 && s.sinceRetry >= RETRY_AFTER) {
    leafId = s.retry[0]
  } else {
    const lines = cachedLinesOf(tree, band)
    // Queued lines come back through the queue only.
    const open = lines.filter((l) => !s.retry.includes(l.leafId))
    const counted = (count: (key: string) => boolean): Scored[] =>
      open.map((line) => ({ line, count: line.keys.filter(count).length })).filter((x) => x.count > 0)
    let line = choose(
      counted((k) => isDue(progress, k, now)),
      'most',
      s.skipped,
      rng,
    )
    const news = counted((k) => moveState(progress, k) === 'new')
    newLeft = news.length > 0
    const room = s.newAllowance - s.introduced.length
    if (line === null && room > 0) {
      const fits = news.filter((x) => x.count <= room)
      line = choose(fits, 'most', s.skipped, rng) ?? choose(news, 'fewest', s.skipped, rng)
    }
    if (line === null && s.reviewAnyway) line = weighted(lines, rng)
    // Nothing else to practise: a waiting retry comes early rather than "caught up".
    leafId = line?.leafId ?? s.retry[0] ?? null
  }
  if (leafId === null) return { session: { ...s, stop: newLeft ? 'cap' : 'caught-up', current: null }, leafId }
  return { session: chooseLine(s, leafId), leafId }
}

/** Starts the line to `leafId` with no slips, as a pick does; Explore's "Practise this line" chooses it directly. */
export function chooseLine(s: PracticeSession, leafId: string): PracticeSession {
  return { ...s, lineNo: s.lineNo + 1, sinceRetry: s.sinceRetry + 1, stop: null, current: { leafId, slips: 0 } }
}

/** "Learn 10 more": this session may introduce NEW_PER_SESSION more New moves. */
export function learnMore(s: PracticeSession): PracticeSession {
  return { ...s, newAllowance: s.newAllowance + NEW_PER_SESSION }
}

/** "Review anyway": from now on, a session with nothing due or New to pick goes on by weight. */
export function reviewAnyway(s: PracticeSession): PracticeSession {
  return { ...s, reviewAnyway: true }
}

/**
 * One review of your move `key`, given the record before it: a New move counts toward "New this session"
 * (once). The same state for a move already remembered.
 */
export function noteReview(s: PracticeSession, progress: Progress, key: string): PracticeSession {
  if (moveState(progress, key) !== 'new' || s.introduced.includes(key)) return s
  return { ...s, introduced: [...s.introduced, key] }
}

/** One more slip on the current line; the same state when there is none. */
export function recordSlip(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  return { ...s, current: { ...s.current, slips: s.current.slips + 1 } }
}

/**
 * The current line is done: counts it (clean when slip-free), takes it off the skipped list and re-queues it
 * after a slip (once; a due retry leaves the front of the queue first). Clears `current`; the same state when
 * there is none.
 */
export function completeLine(s: PracticeSession): PracticeSession {
  const { current } = s
  if (current === null) return s
  const slipped = current.slips > 0
  let retry = s.retry[0] === current.leafId ? s.retry.slice(1) : s.retry
  if (slipped && !retry.includes(current.leafId)) retry = [...retry, current.leafId]
  return {
    ...s,
    done: s.done + 1,
    clean: slipped ? s.clean : s.clean + 1,
    retry,
    sinceRetry: slipped ? 0 : s.sinceRetry,
    skipped: s.skipped.filter((id) => id !== current.leafId),
    current: null,
  }
}

/**
 * Drops the current line and sends it to the back of the line-up (the end of `skipped`); the counters and
 * the retry queue stay as they are. The same state when there is no current line.
 */
export function skipLine(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  const { leafId } = s.current
  return { ...s, skipped: [...s.skipped.filter((id) => id !== leafId), leafId], current: null }
}

/** First-try accuracy: '—' before any line is done, else e.g. '67%'. */
export function accuracy(s: PracticeSession): string {
  return s.done === 0 ? '—' : `${Math.round((100 * s.clean) / s.done)}%`
}
