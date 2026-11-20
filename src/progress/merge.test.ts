import { describe, expect, it } from 'vitest'
import { mergeProgress } from './merge'
import { chosenChapter, emptyProgress, GOALS, recordGame, recordReview, setChapter, setGoal, setLichess, setOpeningIndex } from './progress'
import type { DayTally, Progress } from './progress'

const t = (h: number) => new Date(2026, 9, 6, h).getTime()

describe('mergeProgress', () => {
  it('without an account record the browser record stands', () => {
    const local = recordReview(emptyProgress(), 'a', true, t(10))
    expect(mergeProgress(local, null)).toBe(local)
  })

  it('per move the later review wins; moves only one side has are kept', () => {
    const local = recordReview(recordReview(emptyProgress(), 'a', true, t(10)), 'b', true, t(10))
    const remote = recordReview(recordReview(emptyProgress(), 'a', false, t(12)), 'c', true, t(9))
    const m = mergeProgress(local, remote)
    expect(m.moves.a.state).toBe('learning')
    expect(m.moves.a.clean).toBe(0) // the remote slip at 12:00 is later than the local clean review at 10:00
    expect(m.moves.b.clean).toBe(1)
    expect(m.moves.c.clean).toBe(1)
  })

  it('per date each count is the larger of the two, with the account goal; the goal and the accounts come from the account', () => {
    let local = setGoal(emptyProgress(), 10, t(9))
    local = recordReview(local, 'a', true, t(10), 'punish')
    local = recordGame(local, t(10))
    let remote = setGoal(emptyProgress(), 30, t(9))
    remote = recordReview(recordReview(remote, 'b', true, t(11)), 'c', true, t(11))
    remote = setLichess(remote, 'RemoteName', t(11))
    local = setLichess(local, 'LocalName', t(10))
    const m = mergeProgress(local, remote)
    expect(m.days['2026-10-06']).toEqual({ reviews: 2, goal: 30, punishes: 1, games: 1 })
    expect(m.goal).toBe(30)
    expect(m.lichess?.username).toBe('RemoteName')
    expect(m.chesscom).toBeNull()
  })

  it('opening indexes, rebuild lists and celebrated openings are unioned; celebration dates take the later', () => {
    let local = setOpeningIndex(emptyProgress(), 'italian', ['a', 'b'], ['p'])
    local = { ...local, rebuild: ['scotch'], celebrated: { goalDay: '2026-10-05', openings: ['italian'], fullDay: null } }
    let remote = setOpeningIndex(emptyProgress(), 'italian', ['b', 'c'], ['q'])
    remote = setOpeningIndex(remote, 'sicilian', ['s'])
    remote = { ...remote, rebuild: ['scotch', 'london'], celebrated: { goalDay: '2026-10-04', openings: ['sicilian'], fullDay: '2026-10-01' } }
    const m = mergeProgress(local, remote)
    expect(m.openingIndex).toEqual({ italian: { moves: ['b', 'c', 'a'], punishes: ['q', 'p'] }, sicilian: { moves: ['s'], punishes: [] } })
    expect(m.rebuild).toEqual(['scotch', 'london'])
    expect(m.celebrated).toEqual({ goalDay: '2026-10-05', openings: ['sicilian', 'italian'], fullDay: '2026-10-01' })
  })

  it('no rebuild field when neither side has one', () => {
    expect(mergeProgress(emptyProgress(), emptyProgress())).not.toHaveProperty('rebuild')
  })

  // The merge runs on every page load while signed in, with the result saved to both sides: it must be
  // idempotent, or a day's counts grow on each load (they once doubled: 11, 22, … 45056).
  describe('is idempotent (random records)', () => {
    /** A small seeded generator (mulberry32), so a failure reproduces. */
    const seeded = (seed: number) => () => {
      seed = (seed + 0x6d2b79f5) | 0
      let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296
    }
    const randomRecord = (rand: () => number): Progress => {
      const int = (n: number) => Math.floor(rand() * n)
      const p = emptyProgress()
      for (let d = 1; d <= 6; d++) {
        if (rand() < 0.3) continue
        const reviews = 1 + int(60)
        const tally: DayTally = { reviews, goal: GOALS[int(GOALS.length)] }
        if (rand() < 0.5) tally.punishes = 1 + int(reviews) // a stored count is never 0: the field is absent instead
        if (rand() < 0.5) tally.games = 1 + int(3)
        p.days[`2026-10-0${d}`] = tally
      }
      for (const key of ['a', 'b', 'c', 'd']) {
        if (rand() < 0.4) continue
        p.moves[key] = { state: 'learning', clean: int(3), due: `2026-10-0${1 + int(9)}`, last: t(int(24)) + int(1000) }
      }
      for (const id of ['italian', 'sicilian']) if (rand() < 0.6) p.openingIndex[id] = { moves: ['a', 'b', 'c', 'd'].filter(() => rand() < 0.5), punishes: [] }
      p.goal = GOALS[int(GOALS.length)]
      if (rand() < 0.5) p.celebrated.goalDay = `2026-10-0${1 + int(6)}`
      return p
    }
    /** The day counts alone, absent ones as 0: what must not depend on the order of the merge. */
    const counts = (p: Progress) =>
      Object.fromEntries(
        Object.entries(p.days)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, d]) => [date, { reviews: d.reviews, punishes: d.punishes ?? 0, games: d.games ?? 0 }]),
      )
    const rand = seeded(20261119)
    const pairs = Array.from({ length: 200 }, () => [randomRecord(rand), randomRecord(rand)] as const)

    it('a record merged with itself is unchanged', () => {
      for (const [a] of pairs) expect(mergeProgress(a, structuredClone(a))).toEqual(a)
    })

    it('merging the same account record in again changes nothing: every later page load is a no-op', () => {
      for (const [a, b] of pairs) {
        const once = mergeProgress(a, b)
        expect(mergeProgress(once, b)).toEqual(once)
        // What a reload does: the merge was saved to both sides, and is merged again.
        expect(mergeProgress(once, structuredClone(once))).toEqual(once)
      }
    })

    it('the day counts are the same whichever side is the browser', () => {
      for (const [a, b] of pairs) expect(counts(mergeProgress(a, b))).toEqual(counts(mergeProgress(b, a)))
    })

    it('a day never counts more than the busier side did', () => {
      const a = { ...emptyProgress(), days: { '2026-10-06': { reviews: 11, goal: 20 as const, punishes: 2, games: 1 } } }
      let merged: Progress = a
      for (let load = 0; load < 12; load++) merged = mergeProgress(merged, structuredClone(merged))
      expect(merged.days['2026-10-06']).toEqual({ reviews: 11, goal: 20, punishes: 2, games: 1 })
    })
  })
})

describe('mergeProgress: the chapters you picked', () => {
  it('per opening the later pick wins; an opening only one side picked keeps its pick', () => {
    let local = setChapter(emptyProgress(), 'italian', 'f8c5', t(12))
    local = setChapter(local, 'scotch', 'd8f6', t(9))
    const remote = setChapter(setChapter(emptyProgress(), 'italian', 'h7h6', t(10)), 'sicilian', 'g1f3', t(8))
    const m = mergeProgress(local, remote)
    expect([chosenChapter(m, 'italian'), chosenChapter(m, 'scotch'), chosenChapter(m, 'sicilian')]).toEqual(['f8c5', 'd8f6', 'g1f3'])
    expect(mergeProgress(m, structuredClone(m))).toEqual(m)
  })

  it('no chapters field when neither side has one', () => {
    expect(Object.hasOwn(mergeProgress(emptyProgress(), emptyProgress()), 'chapters')).toBe(false)
  })
})
