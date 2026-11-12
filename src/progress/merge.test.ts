import { describe, expect, it } from 'vitest'
import { mergeProgress } from './merge'
import { cacheAutoLevel, emptyProgress, recordGame, recordReview, setGoal, setLevel, setLevelIndex, setLichess } from './progress'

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

  it('indexes and mastered levels are unioned; celebration dates take the later', () => {
    let local = setLevelIndex(emptyProgress(), 'italian', '1000-1200', ['a', 'b'], ['p'])
    local = { ...local, celebrated: { goalDay: '2026-10-05', mastered: { italian: ['1000-1200'] }, fullDay: null } }
    let remote = setLevelIndex(emptyProgress(), 'italian', '1000-1200', ['b', 'c'])
    remote = setLevelIndex(remote, 'sicilian', '1800plus', ['s'])
    remote = { ...remote, celebrated: { goalDay: '2026-10-04', mastered: { italian: ['1800plus'] }, fullDay: '2026-10-01' } }
    const m = mergeProgress(local, remote)
    expect(m.index.italian['1000-1200']).toEqual(['b', 'c', 'a'])
    expect(m.index.sicilian['1800plus']).toEqual(['s'])
    expect(m.punishIndex.italian['1000-1200']).toEqual(['p'])
    expect(m.celebrated).toEqual({ goalDay: '2026-10-05', mastered: { italian: ['1800plus', '1000-1200'] }, fullDay: '2026-10-01' })
  })

  it('your level: the set level with the later setAt (the account’s on a tie), the Auto cache from this browser', () => {
    const local = cacheAutoLevel(setLevel(emptyProgress(), '1800plus', t(12)), '1000-1200')
    const remote = cacheAutoLevel(setLevel(emptyProgress(), '1000-1200', t(10)), '1400-1600')
    expect(mergeProgress(local, remote).level).toEqual({ set: '1800plus', setAt: t(12), auto: '1000-1200' })
    expect(mergeProgress(setLevel(local, null, t(9)), remote).level, 'Auto earlier than the remote set').toEqual({ set: '1000-1200', setAt: t(10), auto: '1000-1200' })
    expect(mergeProgress(setLevel(local, null, t(11)), remote).level, 'Auto later').toEqual({ set: null, setAt: t(11), auto: '1000-1200' })
    expect(mergeProgress(setLevel(local, '1800plus', t(10)), remote).level.set, 'a tie').toBe('1000-1200')
    expect(mergeProgress(local, emptyProgress()).level.set, 'never set on the account').toBe('1800plus')
    expect(mergeProgress(emptyProgress(), remote).level, 'never set here').toEqual({ set: '1000-1200', setAt: t(10), auto: null })
  })
})
