import type { Rng } from '../drill'
import type { BandId } from '../openings'
import type { BandTree } from '../tree/types'

/**
 * A focused Practice session (design-v2 §4.3): whole lines picked up front, rounds over the root replies,
 * and a retry queue that brings a slipped line back after two others. Every function is pure.
 */
export interface PracticeSession {
  bandId: BandId
  lineNo: number
  done: number
  clean: number
  roundDone: string[] // root-child ids completed this round
  retry: string[] // leaf ids queued to come back
  sinceRetry: number // lines started since the last retry was queued (retry served after ≥ 2)
  current: { leafId: string; rootChildId: string | null; slips: number } | null
}

/** A retry is served once this many other lines have started since it was queued. */
const RETRY_AFTER = 2

export function newSession(bandId: BandId): PracticeSession {
  return { bandId, lineNo: 0, done: 0, clean: 0, roundDone: [], retry: [], sinceRetry: 0, current: null }
}

/** The depth-1 ancestor of `id` (itself at depth 1); null for the root. */
function rootChildOf(band: BandTree, id: string): string | null {
  if (!Object.hasOwn(band.nodes, id)) throw new Error(`Unknown node id: ${id}`)
  if (id === band.rootId) return null
  let n = band.nodes[id]
  while (n.parentId !== band.rootId) {
    if (n.parentId === null) throw new Error(`Node ${id} is not under ${band.rootId}`)
    n = band.nodes[n.parentId]
  }
  return n.id
}

/** Every childless node, depth-first in `children` order, weighted by `pathShare`. A root-only band is one line. */
export function leavesOf(band: BandTree): { leafId: string; rootChildId: string | null; weight: number }[] {
  const root = band.nodes[band.rootId]
  if (root.children.length === 0) return [{ leafId: band.rootId, rootChildId: null, weight: 1 }]
  const out: { leafId: string; rootChildId: string | null; weight: number }[] = []
  const visit = (id: string, rootChildId: string) => {
    const n = band.nodes[id]
    if (n.children.length === 0) out.push({ leafId: id, rootChildId, weight: n.pathShare })
    for (const c of n.children) visit(c, rootChildId)
  }
  for (const c of root.children) visit(c, c)
  return out
}

/**
 * The next line: the oldest retry once it's due (no `rng` call), else one weighted pick among leaves whose
 * root reply isn't done this round (a new round starts when all are). Starts it with no slips.
 */
export function pickLine(s: PracticeSession, band: BandTree, rng: Rng): { session: PracticeSession; leafId: string } {
  let roundDone = s.roundDone
  let pick: { leafId: string; rootChildId: string | null }
  if (s.retry.length > 0 && s.sinceRetry >= RETRY_AFTER) {
    pick = { leafId: s.retry[0], rootChildId: rootChildOf(band, s.retry[0]) }
  } else {
    const leaves = leavesOf(band)
    let candidates = leaves.filter((l) => l.rootChildId === null || !roundDone.includes(l.rootChildId))
    if (candidates.length === 0) {
      roundDone = []
      candidates = leaves
    }
    // Cumulative pick as in drill.ts; float rounding can leave none > r, so fall back to the last.
    const total = candidates.reduce((sum, l) => sum + l.weight, 0)
    const r = rng() * total
    let cumulative = 0
    pick = candidates[candidates.length - 1]
    for (const l of candidates) {
      cumulative += l.weight
      if (cumulative > r) {
        pick = l
        break
      }
    }
  }
  const session: PracticeSession = {
    ...s,
    roundDone,
    lineNo: s.lineNo + 1,
    sinceRetry: s.sinceRetry + 1,
    current: { leafId: pick.leafId, rootChildId: pick.rootChildId, slips: 0 },
  }
  return { session, leafId: pick.leafId }
}

/** One more slip on the current line; the same state when there is none. */
export function recordSlip(s: PracticeSession): PracticeSession {
  if (s.current === null) return s
  return { ...s, current: { ...s.current, slips: s.current.slips + 1 } }
}

/**
 * The current line is done: counts it (clean when slip-free), marks its root reply done this round, and
 * re-queues it after a slip (once; a due retry leaves the front of the queue first). Clears `current`;
 * the same state when there is none.
 */
// `_band` is part of the §4.3 signature; `current` already carries the line's root reply.
export function completeLine(s: PracticeSession, _band: BandTree): PracticeSession {
  const { current } = s
  if (current === null) return s
  const slipped = current.slips > 0
  const roundDone =
    current.rootChildId === null || s.roundDone.includes(current.rootChildId)
      ? s.roundDone
      : [...s.roundDone, current.rootChildId]
  let retry = s.retry[0] === current.leafId ? s.retry.slice(1) : s.retry
  if (slipped && !retry.includes(current.leafId)) retry = [...retry, current.leafId]
  return {
    ...s,
    done: s.done + 1,
    clean: slipped ? s.clean : s.clean + 1,
    roundDone,
    retry,
    sinceRetry: slipped ? 0 : s.sinceRetry,
    current: null,
  }
}

/** Drops the current line; the counters, round and retry queue stay as they are. */
export function skipLine(s: PracticeSession): PracticeSession {
  return { ...s, current: null }
}

/** First-try accuracy: '—' before any line is done, else e.g. '67%'. */
export function accuracy(s: PracticeSession): string {
  return s.done === 0 ? '—' : `${Math.round((100 * s.clean) / s.done)}%`
}

/** One segment per root reply, in `children` order: the current line's is 'current', then 'done' or 'pending'. */
export function roundSegments(
  s: PracticeSession,
  band: BandTree,
): { id: string; state: 'done' | 'current' | 'pending' }[] {
  return band.nodes[band.rootId].children.map((id) => ({
    id,
    state: s.current?.rootChildId === id ? 'current' : s.roundDone.includes(id) ? 'done' : 'pending',
  }))
}
