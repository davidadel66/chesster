/// <reference types="node" />
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  completePlanned,
  focusPlannedLine,
  nextPlanned,
  planEnd,
  planLines,
  planRows,
  planScore,
  skipPlanned,
  startPlan,
} from './plan'
import { chooseLine, finishLine, linesOf, newSession, noteReview, pickLine, recordSlip, reviewAnyway, setScope } from './session'
import type { PlanEntry, PracticeSession } from './session'
import { takeOver } from './ply'
import { chapterOf, chaptersOf, subtreeLeaves } from './chapters'
import { mulberry32, startDrill } from '../drill'
import type { Rng } from '../drill'
import { emptyProgress, recordReview, setChapter } from '../progress/progress'
import type { Progress } from '../progress/progress'
import type { OpeningTree } from '../tree/types'

const readTree = (id: string) =>
  JSON.parse(readFileSync(new URL(`../data/${id}.tree.json`, import.meta.url), 'utf8')) as OpeningTree

const TREE = readTree('italian')
const SCANDINAVIAN = readTree('scandinavian')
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
 * The session really played within the starting chapter: each picked line reviewed clean in the record,
 * nothing kept as settled. Stops when the starting chapter is learned (matching `planLines`, which reads
 * `currentChapter` from the initial record).
 */
function byHand(start: PracticeSession, progress: Progress, rng: Rng, first?: string): string[] {
  const order: string[] = []
  const planned = new Set<string>()
  const startChapter = chapterOf(TREE, first ?? '') ?? chaptersOf(TREE)[0].id
  let s = start
  let p = progress
  const play = (leafId: string) => {
    order.push(leafId)
    planned.add(leafId)
    for (const key of keysOf(leafId)) {
      s = { ...noteReview(s, p, key, true), settled: start.settled }
      p = recordReview(p, key, true, NOW)
    }
    s = finishLine(s)
  }
  if (first !== undefined) {
    s = chooseLine(s, first)
    play(first)
  }
  while (order.length < LINES.length) {
    const next = pickLine(s, TREE, p, NOW, rng, { plannedLeaves: planned })
    if (next.leafId === null) break
    // Stop once a fresh-record run finishes the starting chapter and advances to another chapter.
    if (Object.keys(progress.moves).length === 0 && chapterOf(TREE, next.leafId) !== startChapter) break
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
  return { ...newSession(), lineNo: 1, plan, current: now ? { leafId: now.leafId, slips } : null }
}

describe('planLines: full chapter and subtree planning', () => {
  it('a fresh record plans ALL 13 lines of Two Knights Defense in one uninterrupted session (no 8-line or 10-line cap)', () => {
    const [twoKnights] = chaptersOf(TREE)
    const plan = planLines(newSession(), TREE, emptyProgress(), NOW, mulberry32(7))
    const expected = byHand(newSession(), emptyProgress(), mulberry32(7))
    expect(leaves(plan)).toEqual(expected)
    expect(plan).toHaveLength(13)
    expect(new Set(leaves(plan))).toEqual(new Set(twoKnights.leafIds))
    expect(plan.every((e) => e.state === 'next' && e.retryOf === null)).toBe(true)
  })

  it('scopeNodeId restricts the plan to ALL lines under that internal branch node', () => {
    const polerio = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5' // 7 lines under Polerio Defense
    const plan = planLines(newSession(polerio), TREE, emptyProgress(), NOW, noRng())
    const expected = subtreeLeaves(TREE, polerio)
    expect(plan).toHaveLength(7)
    expect(new Set(leaves(plan))).toEqual(expected)
  })

  it('due moves on three lines: those three first, most due first, as by hand', () => {
    const [a, b, c] = [HEAVY[5], HEAVY[11], HEAVY[2]]
    const own = (leafId: string) => keysOf(leafId).filter((k) => LINES.filter((l) => l.keys.includes(k)).length === 1)
    for (const l of [a, b, c]) expect(own(l.leafId).length).toBeGreaterThan(0)
    const p = allKnown([a, b, c].flatMap((l) => own(l.leafId)))
    const plan = planLines(newSession(), TREE, p, NOW, mulberry32(3))
    expect(leaves(plan)).toEqual(byHand(newSession(), p, mulberry32(3)))
    expect(new Set(leaves(plan))).toEqual(new Set([a.leafId, b.leafId, c.leafId]))
  })

  it('a move shared by every line counts as due for the first line planned only', () => {
    const first = LINES[0].keys[0] // your first move: on every line
    expect(LINES.every((l) => l.keys.includes(first))).toBe(true)
    const plan = planLines(newSession(), TREE, allKnown([first]), NOW, noRng())
    expect(leaves(plan)).toEqual([HEAVY[0].leafId])
  })

  it('plans every due move across the tree without stopping at 8 (covering 100% of due keys, skipping transpositions with 0 unsettled moves)', () => {
    const allDueKeys = new Set(LINES.flatMap((l) => l.keys))
    const plan = planLines(newSession(), TREE, allKnown([...allDueKeys]), NOW, mulberry32(1))
    expect(plan.length).toBeGreaterThan(8)
    expect(new Set(leaves(plan)).size).toBe(plan.length)
    const coveredKeys = new Set(leaves(plan).flatMap(keysOf))
    expect(coveredKeys).toEqual(allDueKeys)
  })

  it('a requested line is the first entry, is not planned again, and the fold goes on after it', () => {
    const asked = HEAVY[9].leafId
    const p = allKnown(LINES.flatMap((l) => l.keys))
    const plan = planLines(newSession(), TREE, p, NOW, mulberry32(1), asked)
    expect(plan[0]).toEqual(entry(asked, 'next'))
    expect(leaves(plan).filter((id) => id === asked)).toHaveLength(1)
    expect(leaves(plan)).toEqual(byHand(newSession(), p, mulberry32(1), asked))
  })

  it('nothing due and nothing New: an empty plan', () => {
    expect(planLines(newSession(), TREE, allKnown(), NOW, noRng())).toEqual([])
  })

  it('moves settled in the session count as neither due nor New', () => {
    const s = { ...newSession(), settled: LINES.flatMap((l) => l.keys) }
    expect(planLines(s, TREE, emptyProgress(), NOW, noRng())).toEqual([])
  })

  it('reviewAnyway plans every playable unique line of the active chapter (or opening) ONCE in deterministic order and terminates', () => {
    // Pick Two Knights Defense explicitly: 13 unique lines, deterministic, no duplicates, no infinite loop.
    const twoKnightsP = setChapter(allKnown(), 'italian', 'g8f6', NOW)
    const planChapter = planLines(reviewAnyway(newSession()), TREE, twoKnightsP, NOW, noRng())
    expect(planChapter).toHaveLength(13)
    expect(new Set(leaves(planChapter))).toEqual(new Set(chaptersOf(TREE)[0].leafIds))

    // Scoped to Polerio Defense (7 lines): plans all 7 unique lines once.
    const polerio = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5'
    const planSubtree = planLines(reviewAnyway(newSession(polerio)), TREE, twoKnightsP, NOW, noRng())
    expect(planSubtree).toHaveLength(7)
    expect(new Set(leaves(planSubtree))).toEqual(subtreeLeaves(TREE, polerio))

    // With all chapters learned and none picked: plans every playable unique line once, covering 100% of moves.
    const planAll = planLines(reviewAnyway(newSession()), TREE, allKnown(), NOW, noRng())
    expect(new Set(leaves(planAll)).size).toBe(planAll.length)
    expect(new Set(leaves(planAll).flatMap(keysOf))).toEqual(new Set(LINES.flatMap((l) => l.keys)))
  })

  it('reviewAnyway terminates cleanly (caught-up, never infinite-looping on transpositions) on Scandinavian 2.exd5', () => {
    const scandLines = linesOf(SCANDINAVIAN)
    const scandKeysByLeaf = new Map(scandLines.map((l) => [l.leafId, l.keys]))
    const p = emptyProgress()
    for (const key of new Set(scandLines.flatMap((l) => l.keys))) {
      p.moves[key] = { state: 'known', clean: 3, due: LATER, last: NOW - 86_400_000 }
    }
    const [exd5] = chaptersOf(SCANDINAVIAN)
    const pickedP = setChapter(p, 'scandinavian', exd5.id, NOW)

    let s = startPlan(reviewAnyway(newSession()), SCANDINAVIAN, pickedP, NOW, noRng())
    const plannedCount = s.plan.length
    expect(plannedCount).toBeGreaterThan(20)
    expect(plannedCount).toBeLessThan(exd5.leafIds.length) // transposition leaves with 0 unsettled moves are not planned

    let curP = pickedP
    while (s.current !== null) {
      for (const key of scandKeysByLeaf.get(s.current.leafId) ?? []) {
        s = noteReview(s, curP, key, true)
        curP = recordReview(curP, key, true, NOW)
      }
      s = nextPlanned(completePlanned(s), SCANDINAVIAN)
    }

    // Zero lines were dropped mid-play, every move in the chapter was reviewed, and planEnd terminates with caught-up!
    expect(s.done).toBe(plannedCount)
    expect(planEnd(s, SCANDINAVIAN, curP, NOW)).toBe('caught-up')
  })

  it('does not change the session it plans for', () => {
    const s = Object.freeze(newSession())
    planLines(s, TREE, emptyProgress(), NOW, noRng())
    expect(s).toEqual(newSession())
  })

  it('performance: planning the largest Black chapter (65-leaf Scandinavian 2.exd5) covers every unique move in under 50ms', () => {
    const [exd5] = chaptersOf(SCANDINAVIAN)
    const scandLines = new Map(linesOf(SCANDINAVIAN).map((l) => [l.leafId, l.keys]))
    // Warm up line/chapter caches once, then measure planning time.
    planLines(newSession(), SCANDINAVIAN, emptyProgress(), NOW, noRng())
    const t0 = performance.now()
    const plan = planLines(newSession(), SCANDINAVIAN, emptyProgress(), NOW, noRng())
    const elapsedMs = performance.now() - t0
    expect(plan.length).toBeGreaterThan(20)
    // Every single unique move in the 65-leaf chapter is covered (transpositions sharing already-settled moves are deduplicated).
    const coveredKeys = new Set(leaves(plan).flatMap((id) => scandLines.get(id) ?? []))
    for (const k of exd5.keys) expect(coveredKeys.has(k)).toBe(true)
    expect(elapsedMs).toBeLessThan(50)
  })
})

describe('startPlan, focusPlannedLine, and nextPlanned', () => {
  it('startPlan plans and starts on the first entry: Line 1, now', () => {
    const s = startPlan(newSession(), TREE, emptyProgress(), NOW, noRng())
    expect(leaves(s.plan)).toEqual(leaves(planLines(newSession(), TREE, emptyProgress(), NOW, noRng())))
    expect(s.plan.map((e) => e.state)).toEqual(['now', ...s.plan.slice(1).map(() => 'next')])
    expect(s.current).toEqual({ leafId: s.plan[0].leafId, slips: 0 })
    expect(s.lineNo).toBe(1)
  })

  it('startPlan accepts { first, scopeNodeId } options object', () => {
    const polerio = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5'
    const colman = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5.c7c6.d5c6.b7c6.d1f3.a8b8.b5d3'
    const s = startPlan(newSession(), TREE, emptyProgress(), NOW, noRng(), { first: colman, scopeNodeId: polerio })
    expect(s.scopeNodeId).toBe(polerio)
    expect(s.current?.leafId).toBe(colman)
    expect(s.plan).toHaveLength(7)
    expect(s.plan[0]).toEqual(entry(colman, 'now'))
  })

  it('an empty plan starts no line', () => {
    const s = startPlan(newSession(), TREE, allKnown(), NOW, noRng())
    expect(s.plan).toEqual([])
    expect(s.current).toBeNull()
    expect(s.lineNo).toBe(0)
  })

  it('a new plan replaces the old one; settled moves carry over', () => {
    const first = startPlan(newSession(), TREE, emptyProgress(), NOW, noRng())
    const played = { ...first, introduced: ['x'], settled: ['y'], plan: first.plan.map((e) => ({ ...e, state: 'clean' as const })), current: null }
    const again = startPlan(played, TREE, emptyProgress(), NOW, noRng())
    expect(again.plan.every((e) => e.state !== 'clean')).toBe(true)
    expect(again.introduced).toEqual(['x'])
    expect(again.settled).toEqual(['y'])
    expect(again.lineNo).toBe(2)
  })

  it('after Review anyway a new plan leaves nothing settled and plans every unique line in the chapter once', () => {
    const p = setChapter(allKnown(), 'italian', 'g8f6', NOW)
    const s = startPlan({ ...reviewAnyway(newSession()), settled: ['x'] }, TREE, p, NOW, mulberry32(5))
    expect(s.settled).toEqual([])
    expect(s.plan).toHaveLength(13)
  })

  it('focusPlannedLine: jumping to a queued line activates it and returns the previous line to next', () => {
    const s0 = startPlan(newSession(), TREE, emptyProgress(), NOW, noRng())
    const first = s0.plan[0].leafId
    const target = s0.plan[5].leafId
    const s1 = focusPlannedLine(s0, TREE, target)
    expect(s1.current).toEqual({ leafId: target, slips: 0 })
    expect(s1.plan[0].state).toBe('next')
    expect(s1.plan[0].leafId).toBe(first)
    expect(s1.plan[5].state).toBe('now')
    expect(s1.plan).toHaveLength(s0.plan.length)
    // Clicking the already active line is a no-op.
    expect(focusPlannedLine(s1, TREE, target)).toBe(s1)
  })

  it('focusPlannedLine: jumping to an already-completed line inserts strictly after all non-next entries so planRows/planScore stay accurate', () => {
    const [a, b, c] = chaptersOf(TREE)[0].leafIds
    // Simulate having jumped ahead to c and finished it cleanly while a and b remain 'next'.
    const before: PracticeSession = {
      ...newSession(),
      lineNo: 1,
      done: 1,
      clean: 1,
      settled: keysOf(c),
      plan: [entry(a, 'next'), entry(b, 'next'), entry(c, 'clean')],
      current: null,
    }
    const focused = focusPlannedLine(before, TREE, c)
    expect(focused.plan).toEqual([entry(a, 'next'), entry(b, 'next'), entry(c, 'clean'), entry(c, 'now')])
    expect(planRows(focused.plan).find((r) => r.leafId === c)?.state).toBe('now')
  })

  it('focusPlannedLine: abandoning an unfinished ad-hoc replay of a completed line drops it cleanly instead of leaving a ghost next duplicate', () => {
    const [l, m] = chaptersOf(TREE)[0].leafIds
    const before: PracticeSession = {
      ...newSession(),
      lineNo: 2,
      done: 1,
      clean: 1,
      plan: [entry(l, 'clean'), entry(m, 'next')],
      current: null,
    }
    const replaying = focusPlannedLine(before, TREE, l)
    expect(replaying.plan).toEqual([entry(l, 'clean'), entry(l, 'now'), entry(m, 'next')])

    // Now switch to m before finishing the ad-hoc replay of l: no ghost l(next) left behind!
    const switched = focusPlannedLine(replaying, TREE, m)
    expect(switched.plan).toEqual([entry(l, 'clean'), entry(m, 'now')])
    expect(switched.plan.filter((e) => e.leafId === l)).toHaveLength(1)
    expect(planRows(switched.plan)).toEqual([
      { leafId: l, state: 'clean', again: false },
      { leafId: m, state: 'now', again: false },
    ])
  })

  it('focusPlannedLine: abandoning a queued retry (retryOf !== null) keeps the retry as next', () => {
    const [l, m] = chaptersOf(TREE)[0].leafIds
    const before: PracticeSession = {
      ...newSession(),
      lineNo: 2,
      done: 1,
      plan: [entry(l, 'slipped'), entry(m, 'next'), entry(l, 'now', 0)],
      current: { leafId: l, slips: 0 },
    }
    const switched = focusPlannedLine(before, TREE, m)
    expect(switched.plan).toEqual([entry(l, 'slipped'), entry(m, 'now'), entry(l, 'next', 0)])
  })

  it('focusPlannedLine: jumping to an already-learned line outside the plan (or already clean) inserts it as now and ensures moves are unsettled to play by hand', () => {
    const [twoKnights] = chaptersOf(TREE)
    const target = twoKnights.leafIds[0]
    const s0 = startPlan({ ...newSession(), settled: keysOf(target) }, TREE, allKnown(), NOW, noRng())
    expect(s0.plan).toEqual([])
    const s1 = focusPlannedLine(s0, TREE, target)
    expect(s1.current).toEqual({ leafId: target, slips: 0 })
    expect(s1.plan).toEqual([entry(target, 'now')])
    // Shared trunk keys stay settled while chapter-specific keys are unsettled so the user plays by hand.
    const trunk = keysOf(target).slice(0, 3)
    const chapterOwn = keysOf(target).slice(3)
    for (const k of trunk) expect(s1.settled).toContain(k)
    for (const k of chapterOwn) expect(s1.settled).not.toContain(k)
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
  const retryDue = (settled: string[]): PracticeSession => ({
    ...newSession(),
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
    before.plan[1] = entry('a', 'now')
    before.plan[3] = entry('a', 'next', 0)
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
    s = completePlanned({ ...s, plan: [entry('c', 'now')], current: { leafId: 'c', slips: 0 } })
    expect(s.played).toEqual(['a', 'c'])
  })

  it('a slipped line is served two lines later', () => {
    let s = startPlan(newSession(), TREE, emptyProgress(), NOW, mulberry32(1))
    const first = s.current!.leafId
    s = nextPlanned(completePlanned(recordSlip(s)), TREE)
    expect(s.current!.leafId).not.toBe(first)
    s = nextPlanned(completePlanned(s), TREE)
    expect(s.current!.leafId).not.toBe(first)
    s = nextPlanned(completePlanned(s), TREE)
    expect(s.current!.leafId).toBe(first)
    expect(s.plan).toHaveLength(14) // 13 lines of Two Knights + 1 retry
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
    const s = startPlan(newSession(), TREE, emptyProgress(), NOW, noRng())
    expect(planEnd(s, TREE, emptyProgress(), NOW)).toBeNull()
    expect(planEnd(completePlanned(s), TREE, emptyProgress(), NOW)).toBeNull()
  })

  it('a fresh record plays all 13 lines of Two Knights Defense cleanly, then advances automatically (more) to the next chapter', () => {
    const { s, p } = playedOut(startPlan(newSession(), TREE, emptyProgress(), NOW, noRng()), emptyProgress())
    expect(s.done).toBe(13)
    expect(s.clean).toBe(13)
    // With no explicit chapter pick, Two Knights is now learned, so autoChapter advances to Classical → 'more'.
    expect(planEnd(s, TREE, p, NOW)).toBe('more')
    const nextChapterSession = startPlan(s, TREE, p, NOW, noRng())
    expect(nextChapterSession.plan).toHaveLength(9) // all 9 lines of Classical Variation
  })

  it('an explicitly picked chapter played out ends with chapter-done (other chapters still have New moves)', () => {
    const startP = setChapter(emptyProgress(), 'italian', 'd7d6', NOW) // Paris Defense: 5 lines
    const { s, p } = playedOut(startPlan(newSession(), TREE, startP, NOW, noRng()), startP)
    expect(s.done).toBe(5)
    expect(planEnd(s, TREE, p, NOW)).toBe('chapter-done')
  })

  it('a scoped subtree played out ends with chapter-done while rest of chapter has New moves', () => {
    const polerio = 'g8f6.f3g5.d7d5.e4d5.c6a5.c4b5'
    const { s, p } = playedOut(startPlan(setScope(newSession(), polerio), TREE, emptyProgress(), NOW, noRng()), emptyProgress())
    expect(s.done).toBe(7)
    expect(planEnd(s, TREE, p, NOW)).toBe('chapter-done')
  })

  it("nothing due and no New move: 'caught-up' at once; Review anyway plans every line once and finishes with caught-up", () => {
    const p = setChapter(allKnown(), 'italian', 'd7d6', NOW) // Paris Defense: 5 lines
    const s = startPlan({ ...newSession(), settled: ['x'] }, TREE, p, NOW, noRng())
    expect(planEnd(s, TREE, p, NOW)).toBe('caught-up')
    const on = startPlan(reviewAnyway(s), TREE, p, NOW, noRng())
    expect(on.settled).toEqual([])
    expect(on.plan).toHaveLength(5)
    expect(planEnd(on, TREE, p, NOW)).toBeNull()
    const finished = playedOut(on, p)
    expect(finished.s.done).toBe(5)
    expect(planEnd(finished.s, TREE, finished.p, NOW)).toBe('caught-up')
  })

  it('a skipped line left over is more to do', () => {
    const p = allKnown(keysOf(HEAVY[3].leafId).slice(-1))
    const s = nextPlanned(skipPlanned(startPlan(newSession(), TREE, p, NOW, noRng())), TREE)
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
  const row = (leafId: string, state: PlanEntry['state'], again = false) => ({ leafId, state, again })

  it("one row per line in the order first planned, with the entry's state", () => {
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
  const chaptersIn = (plan: PlanEntry[]) => leaves(plan).map((id) => chapterOf(TREE, id))
  const grouped = (ids: (string | null)[]) => ids.every((id, i) => i === 0 || id === ids[i - 1] || !ids.slice(0, i).includes(id))

  it('a fresh record: every new line from the most played chapter, 3…Nf6 (Two Knights Defense)', () => {
    for (const seed of [1, 7, 42]) {
      const plan = planLines(newSession(), TREE, emptyProgress(), NOW, mulberry32(seed))
      expect(plan).toHaveLength(13)
      expect(new Set(chaptersIn(plan))).toEqual(new Set(['g8f6']))
    }
  })

  it('a picked chapter: every new line from it', () => {
    const p = setChapter(emptyProgress(), 'italian', 'h7h6', NOW)
    const plan = planLines(newSession(), TREE, p, NOW, mulberry32(3))
    expect(plan).toHaveLength(10)
    expect(new Set(chaptersIn(plan))).toEqual(new Set(['h7h6']))
  })

  it('due lines in several chapters: grouped by chapter, one chapter’s before the next’s', () => {
    const p = allKnown(LINES.flatMap((l) => l.keys))
    for (const seed of [1, 2, 3]) {
      const ids = chaptersIn(planLines(newSession(), TREE, p, NOW, mulberry32(seed)))
      expect(grouped(ids), ids.join(' ')).toBe(true)
    }
    const [a1, a2] = chaptersOf(TREE)[2].leafIds
    const [b1] = chaptersOf(TREE)[3].leafIds
    const due = allKnown([...keysOf(a1), ...keysOf(a2), ...keysOf(b1)].filter((k) => !keysOf(LINES[0].leafId).includes(k)))
    const ids = chaptersIn(planLines(newSession(), TREE, due, NOW, mulberry32(5)))
    expect(grouped(ids), ids.join(' ')).toBe(true)
  })

  it('due reviews first, then all of the current chapter’s new lines', () => {
    const [, classical] = chaptersOf(TREE)
    const p = allKnown(keysOf(classical.leafIds[0]))
    for (const key of chaptersOf(TREE)[0].keys) delete p.moves[key]
    const ids = chaptersIn(planLines(newSession(), TREE, p, NOW, mulberry32(9)))
    expect(ids[0]).toBe('f8c5')
    expect(ids.slice(1).every((id) => id === 'g8f6')).toBe(true)
    expect(ids.slice(1)).toHaveLength(13)
  })
})
