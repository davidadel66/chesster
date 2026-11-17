import { describe, expect, it } from 'vitest'
import { mergeProgress } from './merge'
import { emptyProgress, recordGame, recordReview, setGoal, setLichess, setOpeningIndex } from './progress'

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

  it('days are summed per date with the account goal; the goal and the accounts come from the account', () => {
    let local = setGoal(emptyProgress(), 10, t(9))
    local = recordReview(local, 'a', true, t(10), 'punish')
    local = recordGame(local, t(10))
    let remote = setGoal(emptyProgress(), 30, t(9))
    remote = recordReview(recordReview(remote, 'b', true, t(11)), 'c', true, t(11))
    remote = setLichess(remote, 'RemoteName', t(11))
    local = setLichess(local, 'LocalName', t(10))
    const m = mergeProgress(local, remote)
    expect(m.days['2026-10-06']).toEqual({ reviews: 3, goal: 30, punishes: 1, games: 1 })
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
})
