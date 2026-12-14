/// <reference types="node" />
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { PLAN_LINES, completePlanned, nextPlanned, planEnd, planLines, planRows, planScore, skipPlanned, startPlan } from './plan'
import { chooseLine, finishLine, learnMore, linesOf, newSession, noteReview, pickLine, recordSlip, reviewAnyway } from './session'
import type { PlanEntry, PracticeSession } from './session'
import { takeOver } from './ply'
import { chapterOf, chaptersOf } from './chapters'
import { mulberry32, startDrill } from '../drill'
import type { Rng } from '../drill'
import { emptyProgress, recordReview, setChapter } from '../progress/progress'
import type { Progress } from '../progress/progress'
import type { OpeningTree } from '../tree/types'

// practice-fork spec "5. The session plan (pure)", ticket 02. The tree is the committed Italian; what a plan
// should hold is worked out here by stepping `pickLine` and the progress record, never by the planner.

const TREE = JSON.parse(readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree
const LINES = linesOf(TREE)
const keysOf = (leafId: string): string[] => LINES.find((l) => l.leafId === leafId)!.keys
/** Lines heaviest first (the order ties fall in). */
const HEAVY = [...LINES].sort((a, b) => b.weight - a.weight)

const NOW = new Date(2026, 9, 5, 10, 0).getTime()
const TODAY = '2026-10-05'
const LATER = '2026-11-01'

/** Every move of the tree Known; `dueKeys` due today, the rest not until LATER. */
function allKnown(dueKeys: string[] = []): Progress {
  const p = emptyProgress()
  for (const key of new Set(LINES.flatMap((l) => l.keys))) {
    p.moves[key] = { state: 'known', clean: 3, due: dueKeys.includes(key) ? TODAY : LATER, last: NOW - 86_400_000 }
  }
  return p
}

/**
 * The session really played: each picked line reviewed clean in the record, nothing kept as settled. What
 * the fold must equal.
 */
function byHand(start: PracticeSession, progress: Progress, rng: Rng, first?: string): string[] {
  const order: string[] = []
  let s = start
  let p = progress
  const play = (leafId: string) => {
    order.push(leafId)
    for (const key of keysOf(leafId)) {
      s = { ...noteReview(s, p, key, true), settled: start.settled }
      p = recordReview(p, key, true, NOW)
    }
    s = finishLine(s)
  }
  if (first !== undefined) {
    s = chooseLine(s, first) // the requested line is started as a pick would (due lines then stay in its chapter)
    play(first)
  }
  while (order.length < PLAN_LINES) {
    const next = pickLine(s, TREE, p, NOW, rng)
    if (next.leafId === null) break
    s = next.session
    play(next.leafId)
  }
  return order
}

const leaves = (plan: PlanEntry[]) => plan.map((e) => e.leafId)
const noRng = () => vi.fn<Rng>(() => 0)
const entry = (leafId: string, state: PlanEntry['state'], retryOf: number | null = null): PlanEntry => ({ leafId, state, retryOf })

/** A session on entry `now` of a plan over leaves 'a', 'b', … with the given states. */
function on(states: PlanEntry['state'][], slips = 0): PracticeSession {
  const plan = states.map((state, i) => entry('abcdefgh'[i], state))
  const now = plan.find((e) => e.state === 'now')
  return { ...newSession(10), lineNo: 1, plan, current: now ? { leafId: now.leafId, slips } : null }
}

describe('planLines: the fold of pickLine', () => {
  it('PLAN_LINES is 8', () => {
    expect(PLAN_LINES).toBe(8)
  })

  it('a fresh record: the same lines as picking and playing each clean, and the New allowance runs out mid-plan', () => {
    const plan = planLines(newSession(10), TREE, emptyProgress(), NOW, mulberry32(7))
    const expected = byHand(newSession(10), emptyProgress(), mulberry32(7))
    expect(leaves(plan)).toEqual(expected)
    expect(plan.length).toBeGreaterThan(1)
    expect(plan.length).toBeLessThan(PLAN_LINES) // 10 New moves do not last 8 lines
    expect(plan.every((e) => e.state === 'next' && e.retryOf === null)).toBe(true)
    // The plan introduces the allowance and no more than its last line needs.
    const introduced = new Set(expected.flatMap(keysOf))
    expect(introduced.size).toBeGreaterThanOrEqual(10)
    expect(new Set(expected.slice(0, -1).flatMap(keysOf)).size).toBeLessThan(10)
  })

  it('due moves on three lines: those three first, most due first, as by hand', () => {
    const [a, b, c] = [HEAVY[5], HEAVY[11], HEAVY[2]]
    const own = (leafId: string) => keysOf(leafId).filter((k) => LINES.filter((l) => l.keys.includes(k)).length === 1)
    for (const l of [a, b, c]) expect(own(l.leafId).length).toBeGreaterThan(0)
    const p = allKnown([a, b, c].flatMap((l) => own(l.leafId)))
    const plan = planLines(newSession(10), TREE, p, NOW, mulberry32(3))
    expect(leaves(plan)).toEqual(byHand(newSession(10), p, mulberry32(3)))
    expect(new Set(leaves(plan))).toEqual(new Set([a.leafId, b.leafId, c.leafId]))
  })

  it('a move shared by every line counts as due for the first line planned only', () => {
    const first = LINES[0].keys[0] // your first move: on every line
    expect(LINES.every((l) => l.keys.includes(first))).toBe(true)
    const plan = planLines(newSession(10), TREE, allKnown([first]), NOW, noRng())
    expect(leaves(plan)).toEqual([HEAVY[0].leafId])
  })

  it('New moves shared by two lines count against the allowance once', () => {
    const plan = planLines(newSession(10), TREE, emptyProgress(), NOW, noRng())
    const [first, second] = leaves(plan).map(keysOf)
    const fresh = second.filter((k) => !first.includes(k))
    // The second line fits the room the first left only because the moves they share are not counted again.
    expect(first.length + second.length).toBeGreaterThan(10)
    expect(first.length + fresh.length).toBeLessThanOrEqual(10)
  })

  it('stops at 8 lines, each planned once, when more are due', () => {
    const plan = planLines(newSession(10), TREE, allKnown(LINES.flatMap((l) => l.keys)), NOW, mulberry32(1))
    expect(plan).toHaveLength(8)
    expect(new Set(leaves(plan)).size).toBe(8)
  })

  it('a requested line is the first entry, is not planned again, and the fold goes on after it', () => {
    const asked = HEAVY[9].leafId
    const p = allKnown(LINES.flatMap((l) => l.keys))
    const plan = planLines(newSession(10), TREE, p, NOW, mulberry32(1), asked)
    expect(plan[0]).toEqual(entry(asked, 'next'))
    expect(leaves(plan).filter((id) => id === asked)).toHaveLength(1)
    expect(plan).toHaveLength(8)
    expect(leaves(plan)).toEqual(byHand(newSession(10), p, mulberry32(1), asked))
  })

  it('nothing due and nothing New: an empty plan', () => {
    expect(planLines(newSession(10), TREE, allKnown(), NOW, noRng())).toEqual([])
  })

  it('moves settled in the session count as neither due nor New', () => {
    const s = { ...newSession(10), settled: LINES.flatMap((l) => l.keys) }
    expect(planLines(s, TREE, emptyProgress(), NOW, noRng())).toEqual([])
  })

  it('the same seed gives the same plan, with the rng calls of picking by hand and no more', () => {
    // After Review anyway with nothing due or New, every pick is one rng call.
    const start = reviewAnyway(newSession(10))
    const seeded = (seed: number) => vi.fn<Rng>(mulberry32(seed))
    const a = seeded(42)
    const plan = planLines(start, TREE, allKnown(), NOW, a)
    expect(planLines(start, TREE, allKnown(), NOW, seeded(42))).toEqual(plan)
    expect(leaves(planLines(start, TREE, allKnown(), NOW, seeded(43)))).not.toEqual(leaves(plan))
    const hand = seeded(42)
    expect(leaves(plan)).toEqual(byHand(start, allKnown(), hand))
    expect(hand).toHaveBeenCalledTimes(8)
    expect(a).toHaveBeenCalledTimes(8)
  })

  it('does not change the session it plans for', () => {
    const s = Object.freeze(newSession(10))
    planLines(s, TREE, emptyProgress(), NOW, noRng())
    expect(s).toEqual(newSession(10))
  })
})

describe('startPlan and nextPlanned: moving through the plan', () => {
  it('startPlan plans and starts on the first entry: Line 1, now', () => {
    const s = startPlan(newSession(10), TREE, emptyProgress(), NOW, noRng())
    expect(leaves(s.plan)).toEqual(leaves(planLines(newSession(10), TREE, emptyProgress(), NOW, noRng())))
    expect(s.plan.map((e) => e.state)).toEqual(['now', ...s.plan.slice(1).map(() => 'next')])
    expect(s.current).toEqual({ leafId: s.plan[0].leafId, slips: 0 })
    expect(s.lineNo).toBe(1)
  })

  it('an empty plan starts no line', () => {
    const s = startPlan(newSession(10), TREE, allKnown(), NOW, noRng())
    expect(s.plan).toEqual([])
    expect(s.current).toBeNull()
    expect(s.lineNo).toBe(0)
  })

  it('a new plan replaces the old one; settled moves and the allowance carry over', () => {
    const first = startPlan(newSession(10), TREE, emptyProgress(), NOW, noRng())
    const played = { ...first, introduced: ['x'], settled: ['y'], plan: first.plan.map((e) => ({ ...e, state: 'clean' as const })), current: null }
    const again = startPlan(played, TREE, emptyProgress(), NOW, noRng())
    expect(again.plan.every((e) => e.state !== 'clean')).toBe(true)
    expect(again.introduced).toEqual(['x'])
    expect(again.settled).toEqual(['y'])
    expect(again.lineNo).toBe(2)
  })

  it('after Review anyway a new plan ("Keep going") leaves nothing settled', () => {
    const s = startPlan({ ...reviewAnyway(newSession(10)), settled: ['x'] }, TREE, allKnown(), NOW, mulberry32(5))
    expect(s.settled).toEqual([])
    expect(s.plan).toHaveLength(8)
  })

  it('nextPlanned starts the first entry still to come: the line number + 1, no slips', () => {
    const s = nextPlanned(on(['clean', 'skipped', 'next', 'next']), TREE)
    expect(s.plan.map((e) => e.state)).toEqual(['clean', 'skipped', 'now', 'next'])
    expect(s.current).toEqual({ leafId: 'c', slips: 0 })
    expect(s.lineNo).toBe(2)
  })

  it('nextPlanned with nothing to come starts no line', () => {
    const before = on(['clean', 'slipped'])
    const s = nextPlanned(before, TREE)
    expect(s.current).toBeNull()
    expect(s.plan).toEqual(before.plan)
    expect(s.lineNo).toBe(1)
  })
})

describe('nextPlanned: an entry with nothing left for you to play is dropped (ADR 0011)', () => {
  const [a, b, c] = HEAVY.map((l) => l.leafId)
  /** Line a slipped, b played, a's retry next, then c. */
  const retryDue = (settled: string[]): PracticeSession => ({
    ...newSession(10),
    lineNo: 2,
    settled,
    plan: [entry(a, 'slipped'), entry(b, 'clean'), entry(a, 'next', 0), entry(c, 'next')],
  })

  it('a retry whose moves are all settled when its turn comes is dropped: the entry after it starts', () => {
    const s = nextPlanned(retryDue(keysOf(a)), TREE)
    expect(s.plan).toEqual([entry(a, 'slipped'), entry(b, 'clean'), entry(c, 'now')])
    expect(s).toMatchObject({ lineNo: 3, current: { leafId: c, slips: 0 } })
  })

  it('with one move unsettled it stays', () => {
    const s = nextPlanned(retryDue(keysOf(a).slice(1)), TREE)
    expect(s.plan).toEqual([entry(a, 'slipped'), entry(b, 'clean'), entry(a, 'now', 0), entry(c, 'next')])
    expect(s.current).toEqual({ leafId: a, slips: 0 })
  })

  it('a line planned twice (picks by weight) is not played twice', () => {
    const before = { ...newSession(10), lineNo: 1, settled: keysOf(a), plan: [entry(a, 'clean'), entry(a, 'next'), entry(b, 'next')] }
    expect(nextPlanned(before, TREE).plan).toEqual([entry(a, 'clean'), entry(b, 'now')])
  })

  it('"nothing left" is the ply rule’s: with a line’s keys settled it plays to its end by itself, and not with one missing', () => {
    for (const line of LINES) {
      expect(takeOver(startDrill(TREE, line.leafId), line.keys, () => 0).status).toBe('complete')
      expect(takeOver(startDrill(TREE, line.leafId), line.keys.slice(0, -1), () => 0).status).toBe('your-move')
    }
  })

  it('planEnd does not wait for an entry that will be dropped: the plan ends with the last line played', () => {
    const p = allKnown(LINES.flatMap((l) => l.keys))
    expect(planEnd({ ...retryDue(keysOf(a)), plan: retryDue([]).plan.slice(0, 3) }, TREE, p, NOW)).toBe('more')
    expect(planEnd({ ...retryDue(keysOf(a).slice(1)), plan: retryDue([]).plan.slice(0, 3) }, TREE, p, NOW)).toBeNull()
  })

  it('nothing left on any entry to come: they are dropped and no line starts', () => {
    const before = { ...retryDue([...keysOf(a), ...keysOf(c)]), current: { leafId: b, slips: 0 } }
    const s = nextPlanned(before, TREE)
    expect(s.plan).toEqual([entry(a, 'slipped'), entry(b, 'clean')])
    expect(s.current).toBeNull()
    expect(s.lineNo).toBe(2)
  })
})

describe('completePlanned: a slipped line comes back after two others', () => {
  it('clean: the entry is clean, done and clean + 1, nothing is added', () => {
    const s = completePlanned(on(['now', 'next', 'next', 'next']))
    expect(s.plan).toEqual([entry('a', 'clean'), entry('b', 'next'), entry('c', 'next'), entry('d', 'next')])
    expect(s).toMatchObject({ done: 1, clean: 1, current: null })
  })

  it('a slip: the entry is slipped and its retry goes in after the next two entries', () => {
    const s = completePlanned(on(['now', 'next', 'next', 'next'], 1))
    expect(s.plan).toEqual([entry('a', 'slipped'), entry('b', 'next'), entry('c', 'next'), entry('a', 'next', 0), entry('d', 'next')])
    expect(s).toMatchObject({ done: 1, clean: 0, current: null })
  })

  it('a slip with one entry left, or none: the retry goes at the end', () => {
    expect(completePlanned(on(['clean', 'now', 'next'], 2)).plan).toEqual([
      entry('a', 'clean'),
      entry('b', 'slipped'),
      entry('c', 'next'),
      entry('b', 'next', 1),
    ])
    expect(completePlanned(on(['clean', 'now'], 1)).plan).toEqual([entry('a', 'clean'), entry('b', 'slipped'), entry('b', 'next', 1)])
  })

  it('a second slip on the same line while its retry waits adds nothing', () => {
    const before = on(['slipped', 'now', 'next', 'next'], 1)
    before.plan[1] = entry('a', 'now') // the same line again
    before.plan[3] = entry('a', 'next', 0) // its retry, waiting
    before.current = { leafId: 'a', slips: 1 }
    const s = completePlanned(before)
    expect(s.plan).toEqual([entry('a', 'slipped'), entry('a', 'slipped'), entry('c', 'next'), entry('a', 'next', 0)])
  })

  it('a retry slipped again comes back again', () => {
    const before = on(['slipped', 'clean', 'now'], 1)
    before.plan[2] = entry('a', 'now', 0)
    before.current = { leafId: 'a', slips: 1 }
    expect(completePlanned(before).plan).toEqual([entry('a', 'slipped'), entry('b', 'clean'), entry('a', 'slipped', 0), entry('a', 'next', 2)])
  })

  it('a completed line leaves the skipped list', () => {
    expect(completePlanned({ ...on(['now']), skipped: ['a', 'z'] }).skipped).toEqual(['z'])
  })

  it('no current line: the same state', () => {
    const s = on(['clean', 'next'])
    expect(completePlanned(s)).toBe(s)
  })

  it('the session keeps the lines completed, in order, across plans; a skipped line is not one', () => {
    let s = completePlanned(on(['now', 'next', 'next'], 1))
    expect(s.played).toEqual(['a'])
    s = skipPlanned({ ...s, current: { leafId: 'b', slips: 0 }, plan: s.plan.map((e, i) => (i === 1 ? { ...e, state: 'now' } : e)) })
    expect(s.played).toEqual(['a'])
    s = completePlanned({ ...s, plan: [entry('c', 'now')], current: { leafId: 'c', slips: 0 } }) // a new plan
    expect(s.played).toEqual(['a', 'c'])
  })

  it('a slipped line is served two lines later', () => {
    let s = startPlan(newSession(10), TREE, allKnown(LINES.flatMap((l) => l.keys)), NOW, mulberry32(1))
    const first = s.current!.leafId
    s = nextPlanned(completePlanned(recordSlip(s)), TREE)
    expect(s.current!.leafId).not.toBe(first)
    s = nextPlanned(completePlanned(s), TREE)
    expect(s.current!.leafId).not.toBe(first)
    s = nextPlanned(completePlanned(s), TREE)
    expect(s.current!.leafId).toBe(first)
    expect(s.plan).toHaveLength(9) // the retry is extra to the 8
    expect(s.plan.map((e) => e.state).slice(0, 4)).toEqual(['slipped', 'clean', 'clean', 'now'])
  })
})

describe('skipPlanned', () => {
  it('the entry is skipped and the line goes last in later picks; nothing is counted', () => {
    const s = skipPlanned(on(['now', 'next']))
    expect(s.plan).toEqual([entry('a', 'skipped'), entry('b', 'next')])
    expect(s).toMatchObject({ skipped: ['a'], done: 0, current: null })
  })

  it('no current line: the same state', () => {
    const s = on(['clean'])
    expect(skipPlanned(s)).toBe(s)
  })
})

describe('planEnd: what follows the last line', () => {
  /** The plan played through clean in the session and the record. */
  function playedOut(start: PracticeSession, progress: Progress): { s: PracticeSession; p: Progress } {
    let s = start
    let p = progress
    while (s.current !== null) {
      for (const key of keysOf(s.current.leafId)) {
        s = noteReview(s, p, key, true)
        p = recordReview(p, key, true, NOW)
      }
      s = nextPlanned(completePlanned(s), TREE)
    }
    return { s, p }
  }

  it('null while a line is in hand or one is still to come', () => {
    const s = startPlan(newSession(10), TREE, emptyProgress(), NOW, noRng())
    expect(planEnd(s, TREE, emptyProgress(), NOW)).toBeNull()
    expect(planEnd(completePlanned(s), TREE, emptyProgress(), NOW)).toBeNull()
  })

  it("more than 8 lines due: 'more' after the plan, and the next plan holds other lines", () => {
    const { s, p } = playedOut(startPlan(newSession(10), TREE, allKnown(LINES.flatMap((l) => l.keys)), NOW, mulberry32(1)), allKnown(LINES.flatMap((l) => l.keys)))
    expect(planEnd(s, TREE, p, NOW)).toBe('more')
    const again = startPlan(s, TREE, p, NOW, mulberry32(1))
    expect(again.plan.length).toBeGreaterThan(0)
    expect(leaves(again.plan).filter((id) => leaves(s.plan).includes(id))).toEqual([])
  })

  it("a fresh record at goal 10: 'cap' after the plan; Learn 10 more raises the allowance by 10 and plans", () => {
    const { s, p } = playedOut(startPlan(newSession(10), TREE, emptyProgress(), NOW, noRng()), emptyProgress())
    expect(planEnd(s, TREE, p, NOW)).toBe('cap')
    const more = startPlan(learnMore(s, 10), TREE, p, NOW, noRng())
    expect(more.newAllowance).toBe(20)
    expect(more.plan.length).toBeGreaterThan(0)
    expect(more.current).not.toBeNull()
  })

  it('a fresh record at the default goal (20): the first plan introduces more than 10 New moves, at most 20', () => {
    const plan = planLines(newSession(20), TREE, emptyProgress(), NOW, noRng())
    const introduced = new Set(leaves(plan).flatMap(keysOf))
    expect(introduced.size).toBeGreaterThan(10)
    expect(introduced.size).toBeLessThanOrEqual(20)
  })

  it("a fresh record at the default goal (20): plans played out (Keep going between them) stop at 'cap' with 20 New moves introduced; Learn 20 more plans", () => {
    let { s, p } = playedOut(startPlan(newSession(20), TREE, emptyProgress(), NOW, noRng()), emptyProgress())
    for (let plans = 1; planEnd(s, TREE, p, NOW) === 'more' && plans < 10; plans++) ({ s, p } = playedOut(startPlan(s, TREE, p, NOW, noRng()), p))
    expect(planEnd(s, TREE, p, NOW)).toBe('cap')
    expect(s.introduced).toHaveLength(20)
    const more = startPlan(learnMore(s, 20), TREE, p, NOW, noRng())
    expect(more.newAllowance).toBe(40)
    expect(more.current).not.toBeNull()
  })

  it("nothing due and no New move: 'caught-up' at once; Review anyway empties settled and plans 8 lines by weight", () => {
    const s = startPlan({ ...newSession(10), settled: ['x'] }, TREE, allKnown(), NOW, noRng())
    expect(planEnd(s, TREE, allKnown(), NOW)).toBe('caught-up')
    const rng = vi.fn<Rng>(mulberry32(5))
    const on = startPlan(reviewAnyway(s), TREE, allKnown(), NOW, rng)
    expect(on.settled).toEqual([])
    expect(on.plan).toHaveLength(8)
    expect(rng).toHaveBeenCalledTimes(8)
    expect(planEnd(on, TREE, allKnown(), NOW)).toBeNull()
  })

  it('a skipped line left over is more to do', () => {
    const p = allKnown(keysOf(HEAVY[3].leafId).slice(-1))
    const s = nextPlanned(skipPlanned(startPlan(newSession(10), TREE, p, NOW, noRng())), TREE)
    expect(s.current).toBeNull()
    expect(planEnd(s, TREE, p, NOW)).toBe('more')
  })
})

describe('planScore: "{n} of {m} clean"', () => {
  it('counts each line played once, by its latest state; skipped lines and lines to come are left out', () => {
    const plan = [entry('a', 'clean'), entry('b', 'slipped'), entry('c', 'skipped'), entry('d', 'slipped'), entry('b', 'clean', 1), entry('e', 'next')]
    expect(planScore(plan)).toEqual({ clean: 2, lines: 3 })
  })

  it('an empty plan: 0 of 0', () => {
    expect(planScore([])).toEqual({ clean: 0, lines: 0 })
  })
})

describe('planRows', () => {
  const entry = (leafId: string, state: PlanEntry['state'], retryOf: number | null = null): PlanEntry => ({ leafId, state, retryOf })
  const row = (leafId: string, state: PlanEntry['state'], again = false) => ({ leafId, state, again })

  it('one row per line in the order first planned, with the entry\'s state', () => {
    expect(planRows([entry('a', 'clean'), entry('b', 'now'), entry('c', 'next')])).toEqual([row('a', 'clean'), row('b', 'now'), row('c', 'next')])
  })

  it('a line waiting to come back after a slip adds no row, still reads slipped, and is marked again', () => {
    const plan = [entry('a', 'slipped'), entry('b', 'now'), entry('c', 'next'), entry('a', 'next', 0)]
    expect(planRows(plan)).toEqual([row('a', 'slipped', true), row('b', 'now'), row('c', 'next')])
  })

  it('once back, the line shows its latest state: now (still again), then how the retry went (again no more)', () => {
    const back = [entry('a', 'slipped'), entry('b', 'clean'), entry('c', 'skipped'), entry('a', 'now', 0)]
    expect(planRows(back)[0]).toEqual(row('a', 'now', true))
    expect(planRows([...back.slice(0, 3), entry('a', 'clean', 0)])).toEqual([row('a', 'clean'), row('b', 'clean'), row('c', 'skipped')])
  })

  it('a retry that slips again is no longer marked until it is planned back', () => {
    const plan = [entry('a', 'slipped'), entry('b', 'clean'), entry('c', 'clean'), entry('a', 'slipped', 0)]
    expect(planRows(plan)[0]).toEqual(row('a', 'slipped'))
    expect(planRows([...plan, entry('d', 'now'), entry('a', 'next', 3)])[0]).toEqual(row('a', 'slipped', true))
  })

  it('no rows for an empty plan', () => {
    expect(planRows([])).toEqual([])
  })
})

describe('planLines: chapters (practice-chapters)', () => {
  /** The chapter of each planned line, in order. */
  const chaptersIn = (plan: PlanEntry[]) => leaves(plan).map((id) => chapterOf(TREE, id))
  /** Whether the plan, once it has left a chapter, never comes back to it. */
  const grouped = (ids: (string | null)[]) => ids.every((id, i) => i === 0 || id === ids[i - 1] || !ids.slice(0, i).includes(id))

  it('a fresh record: every new line from the most played chapter, 3…Nf6 (Two Knights Defense)', () => {
    for (const seed of [1, 7, 42]) {
      const plan = planLines(newSession(10), TREE, emptyProgress(), NOW, mulberry32(seed))
      expect(plan.length).toBeGreaterThan(0)
      expect(new Set(chaptersIn(plan))).toEqual(new Set(['g8f6']))
    }
  })

  it('a picked chapter: every new line from it', () => {
    const p = setChapter(emptyProgress(), 'italian', 'h7h6', NOW)
    expect(new Set(chaptersIn(planLines(newSession(10), TREE, p, NOW, mulberry32(3))))).toEqual(new Set(['h7h6']))
  })

  it('due lines in several chapters: grouped by chapter, one chapter’s before the next’s', () => {
    const p = allKnown(LINES.flatMap((l) => l.keys))
    for (const seed of [1, 2, 3]) {
      const ids = chaptersIn(planLines(newSession(10), TREE, p, NOW, mulberry32(seed)))
      expect(grouped(ids), ids.join(' ')).toBe(true)
    }
    // Two due lines, one in each of two chapters, and a third in the first: the first chapter's two come together.
    const [a1, a2] = chaptersOf(TREE)[2].leafIds
    const [b1] = chaptersOf(TREE)[3].leafIds
    const due = allKnown([...keysOf(a1), ...keysOf(a2), ...keysOf(b1)].filter((k) => !keysOf(LINES[0].leafId).includes(k)))
    const ids = chaptersIn(planLines(newSession(10), TREE, due, NOW, mulberry32(5)))
    expect(grouped(ids), ids.join(' ')).toBe(true)
  })

  it('due reviews first, then the current chapter’s new lines', () => {
    const [, classical] = chaptersOf(TREE)
    // Every move Known except the Two Knights' own (New); one Classical line due.
    const p = allKnown(keysOf(classical.leafIds[0]))
    for (const key of chaptersOf(TREE)[0].keys) delete p.moves[key]
    const ids = chaptersIn(planLines(newSession(10), TREE, p, NOW, mulberry32(9)))
    expect(ids[0]).toBe('f8c5')
    expect(ids.slice(1).every((id) => id === 'g8f6')).toBe(true)
    expect(ids.length).toBeGreaterThan(1)
  })
})
