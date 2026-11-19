import { describe, expect, it } from 'vitest'
import type { AnalysisRow } from '../analysis/queue'
import type { GameSummary } from '../progress/progress'
import { ACCOUNT_EMPTY, ACCOUNT_LOADING, accountDataOf, accountReducer, gamesAfterSync, valueOr } from './accountData'
import type { AccountAction, AccountState } from './accountData'
import type { Connection } from './connections'

const site = (username: string, last_synced_at: string | null = null): Connection => ({ platform: 'lichess', username, verified: true, last_synced_at, last_error: null })
const game = (openingId: string) => ({ openingId }) as GameSummary
const row = (id: string, version = 1) => ({ id, version }) as AnalysisRow

const START: AccountState = { userId: null, data: ACCOUNT_LOADING }
const run = (actions: AccountAction[], from = START) => actions.reduce(accountReducer, from)
/** An account whose three reads have landed. */
const loaded = () =>
  run([
    { type: 'start', userId: 'u1' },
    { type: 'loaded', userId: 'u1', part: 'connections', value: [site('david')] },
    { type: 'loaded', userId: 'u1', part: 'games', value: { g1: game('italian') } },
    { type: 'loaded', userId: 'u1', part: 'analysis', value: { g1: row('g1') } },
  ])

describe('accountReducer', () => {
  it('starts an account with its three parts loading', () => {
    expect(run([{ type: 'start', userId: 'u1' }])).toEqual({ userId: 'u1', data: ACCOUNT_LOADING })
    expect(ACCOUNT_LOADING).toEqual({ connections: { status: 'loading' }, games: { status: 'loading' }, analysis: { status: 'loading' }, gamesReloadError: null })
  })

  it('lands each part on its own: the games are done while the analysis rows still load', () => {
    const s = run([
      { type: 'start', userId: 'u1' },
      { type: 'loaded', userId: 'u1', part: 'games', value: { g1: game('italian') } },
    ])
    expect(s.data.games).toEqual({ status: 'done', value: { g1: game('italian') } })
    expect(s.data.connections).toEqual({ status: 'loading' })
    expect(s.data.analysis).toEqual({ status: 'loading' })
  })

  it('a first read that fails is an error on that part alone; reading it again goes back to loading', () => {
    const failed = run([
      { type: 'start', userId: 'u1' },
      { type: 'loaded', userId: 'u1', part: 'connections', value: [] },
      { type: 'failed', userId: 'u1', part: 'games', message: 'the database is unavailable' },
    ])
    expect(failed.data.games).toEqual({ status: 'error', message: 'the database is unavailable' })
    expect(failed.data.connections).toEqual({ status: 'done', value: [] })
    expect(failed.data.gamesReloadError).toBeNull()
    expect(run([{ type: 'reading', userId: 'u1', part: 'games' }], failed).data.games).toEqual({ status: 'loading' })
  })

  it('reading a loaded part again keeps its rows on show', () => {
    const s = loaded()
    expect(run([{ type: 'reading', userId: 'u1', part: 'games' }], s)).toBe(s)
  })

  it('a reload that fails after a good read keeps the rows; for the games it is remembered until a read lands', () => {
    const s = run([{ type: 'failed', userId: 'u1', part: 'games', message: 'offline' }], loaded())
    expect(s.data.games).toEqual({ status: 'done', value: { g1: game('italian') } })
    expect(s.data.gamesReloadError).toBe('offline')
    const again = run([{ type: 'loaded', userId: 'u1', part: 'games', value: { g1: game('italian'), g2: game('sicilian') } }], s)
    expect(again.data.gamesReloadError).toBeNull()
    expect(Object.keys((again.data.games as { value: object }).value)).toEqual(['g1', 'g2'])

    const sites = run([{ type: 'failed', userId: 'u1', part: 'connections', message: 'offline' }], loaded())
    expect(sites.data.connections).toEqual({ status: 'done', value: [site('david')] })
    expect(sites.data.gamesReloadError).toBeNull()
  })

  it('a sync’s connections replace the store’s, whatever they were, and touch nothing else', () => {
    const before = loaded()
    const s = run([{ type: 'connections', userId: 'u1', connections: [site('david', '2026-11-19T10:00:00Z')] }], before)
    expect(s.data.connections).toEqual({ status: 'done', value: [site('david', '2026-11-19T10:00:00Z')] })
    expect(s.data.games).toBe(before.data.games)
    expect(s.data.analysis).toBe(before.data.analysis)
    const early = run([
      { type: 'start', userId: 'u1' },
      { type: 'connections', userId: 'u1', connections: [site('david')] },
    ])
    expect(early.data.connections).toEqual({ status: 'done', value: [site('david')] })
  })

  it('puts one analysis row among the loaded ones, and sets them all', () => {
    const two = run([{ type: 'loaded', userId: 'u1', part: 'games', value: { g1: game('italian'), g2: game('italian') } }], loaded())
    const s = run([{ type: 'putAnalysisRow', userId: 'u1', row: row('g2') }, { type: 'putAnalysisRow', userId: 'u1', row: row('g1', 2) }], two)
    expect(s.data.analysis).toEqual({ status: 'done', value: { g1: row('g1', 2), g2: row('g2') } })
    expect(run([{ type: 'setAnalysis', userId: 'u1', rows: { g2: row('g2', 3) } }], s).data.analysis).toEqual({ status: 'done', value: { g2: row('g2', 3) } })
    // Before the rows are read there is nothing to put one among: the read brings it.
    const early = run([{ type: 'start', userId: 'u1' }, { type: 'putAnalysisRow', userId: 'u1', row: row('g2') }])
    expect(early.data.analysis).toEqual({ status: 'loading' })
    expect(run([{ type: 'setAnalysis', userId: 'u1', rows: {} }], early).data.analysis).toEqual({ status: 'done', value: {} })
  })

  it('never holds a row for a game that is not among the loaded games (written or read as its game went)', () => {
    const s = run([{ type: 'putAnalysisRow', userId: 'u1', row: row('gone') }], loaded())
    expect(s.data.analysis).toEqual({ status: 'done', value: { g1: row('g1') } })
    expect(run([{ type: 'setAnalysis', userId: 'u1', rows: { g1: row('g1', 2), gone: row('gone') } }], s).data.analysis).toEqual({ status: 'done', value: { g1: row('g1', 2) } })
  })

  it('a game read again with other moves loses its row: the evals were another game’s', () => {
    const moved = (moves: string[]) => ({ openingId: 'italian', moves }) as GameSummary
    const from = run([{ type: 'loaded', userId: 'u1', part: 'games', value: { g1: moved(['e2e4', 'e7e5']) } }], loaded())
    expect(run([{ type: 'loaded', userId: 'u1', part: 'games', value: { g1: moved(['e2e4', 'e7e5']) } }], from).data.analysis).toBe(from.data.analysis)
    expect(run([{ type: 'loaded', userId: 'u1', part: 'games', value: { g1: moved(['e2e4', 'c7c5']) } }], from).data.analysis).toEqual({ status: 'done', value: {} })
  })

  it('games read again without some of them: their analysis rows go too (the database cascades the same way)', () => {
    const s = run(
      [
        { type: 'loaded', userId: 'u1', part: 'analysis', value: { g1: row('g1'), g2: row('g2') } },
        { type: 'loaded', userId: 'u1', part: 'games', value: { g2: game('italian') } },
      ],
      loaded(),
    )
    expect(s.data.analysis).toEqual({ status: 'done', value: { g2: row('g2') } })
    // Nothing gone: the rows are the same object (no render for it).
    const same = accountReducer(s, { type: 'loaded', userId: 'u1', part: 'games', value: { g2: game('italian'), g3: game('sicilian') } })
    expect(same.data.analysis).toBe(s.data.analysis)
  })

  describe('a sync’s game rows are merged (fast-sync 07)', () => {
    const moved = (moves: string[], inBookPlies = 2) => ({ openingId: 'italian', moves, inBookPlies }) as GameSummary
    const carried = (id: string, summary: GameSummary) => ({ id, platform: 'lichess' as const, summary })
    const from = () =>
      run(
        [
          { type: 'loaded', userId: 'u1', part: 'games', value: { g1: moved(['e2e4', 'e7e5']), g2: moved(['d2d4', 'd7d5']) } },
          { type: 'loaded', userId: 'u1', part: 'analysis', value: { g1: row('g1'), g2: row('g2') } },
        ],
        loaded(),
      )
    const gamesOf = (s: AccountState) => (s.data.games as { value: Record<string, GameSummary> }).value

    it('adds a new game beside the others, which stay the same objects, as do the analysis rows and the connections', () => {
      const before = from()
      const s = run([{ type: 'mergeGames', userId: 'u1', rows: [carried('g3', moved(['c2c4']))] }], before)
      expect(Object.keys(gamesOf(s))).toEqual(['g1', 'g2', 'g3'])
      expect(gamesOf(s).g3).toEqual(moved(['c2c4']))
      expect(gamesOf(s).g1).toBe(gamesOf(before).g1)
      expect(gamesOf(s).g2).toBe(gamesOf(before).g2)
      expect(s.data.games, 'a new load, so the queue and the pages see the change').not.toBe(before.data.games)
      expect(s.data.analysis).toBe(before.data.analysis)
      expect(s.data.connections).toBe(before.data.connections)
    })

    it('replaces a rewritten game; with the same moves its analysis row stands (the queue derives it again)', () => {
      const before = from()
      const s = run([{ type: 'mergeGames', userId: 'u1', rows: [carried('g1', moved(['e2e4', 'e7e5'], 1))] }], before)
      expect(gamesOf(s).g1.inBookPlies).toBe(1)
      expect(gamesOf(s).g2).toBe(gamesOf(before).g2)
      expect(s.data.analysis).toBe(before.data.analysis)
    })

    it('a game rewritten with other moves loses its row, as when the games are read', () => {
      const s = run([{ type: 'mergeGames', userId: 'u1', rows: [carried('g1', moved(['e2e4', 'c7c5']))] }], from())
      expect(s.data.analysis).toEqual({ status: 'done', value: { g2: row('g2') } })
    })

    it('folds a row as the games read does: a stored level field is not kept', () => {
      const old = { ...moved(['c2c4']), bandId: '1400' } as GameSummary
      expect(gamesOf(run([{ type: 'mergeGames', userId: 'u1', rows: [carried('g3', old)] }], from())).g3).toEqual(moved(['c2c4']))
    })

    it('no rows change nothing; nor do rows before the games are read (the read brings them), or another account’s', () => {
      const before = from()
      expect(run([{ type: 'mergeGames', userId: 'u1', rows: [] }], before)).toBe(before)
      const early = run([{ type: 'start', userId: 'u1' }])
      expect(run([{ type: 'mergeGames', userId: 'u1', rows: [carried('g3', moved(['c2c4']))] }], early)).toBe(early)
      expect(run([{ type: 'mergeGames', userId: 'u2', rows: [carried('g3', moved(['c2c4']))] }], before)).toBe(before)
    })
  })

  it('another account starts over, and what was read for the last one no longer lands', () => {
    const next = run([{ type: 'start', userId: 'u2' }], loaded())
    expect(next).toEqual({ userId: 'u2', data: ACCOUNT_LOADING })
    const late: AccountAction[] = [
      { type: 'loaded', userId: 'u1', part: 'games', value: { g1: game('italian') } },
      { type: 'failed', userId: 'u1', part: 'analysis', message: 'offline' },
      { type: 'connections', userId: 'u1', connections: [site('david')] },
      { type: 'putAnalysisRow', userId: 'u1', row: row('g1') },
      { type: 'setAnalysis', userId: 'u1', rows: {} },
      { type: 'reading', userId: 'u1', part: 'games' },
    ]
    expect(run(late, next)).toBe(next)
    expect(run([{ type: 'start', userId: null }], loaded())).toEqual({ userId: null, data: ACCOUNT_LOADING })
  })
})

describe('accountDataOf', () => {
  it('is the account’s data only for the account signed in', () => {
    const s = loaded()
    expect(accountDataOf(s, 'in', 'u1')).toBe(s.data)
    expect(accountDataOf(s, 'in', 'u2')).toBe(ACCOUNT_LOADING)
    expect(accountDataOf(s, 'loading', null)).toBe(ACCOUNT_LOADING)
  })

  it('is empty and loaded when signed out or with accounts off', () => {
    expect(accountDataOf(loaded(), 'out', null)).toBe(ACCOUNT_EMPTY)
    expect(accountDataOf(START, 'off', null)).toBe(ACCOUNT_EMPTY)
    expect(ACCOUNT_EMPTY.connections).toEqual({ status: 'done', value: [] })
    expect(ACCOUNT_EMPTY.games).toEqual({ status: 'done', value: {} })
    expect(ACCOUNT_EMPTY.analysis).toEqual({ status: 'done', value: {} })
  })
})

describe('valueOr', () => {
  it('is the value once read, else the fallback', () => {
    expect(valueOr({ status: 'done', value: [1] }, null)).toEqual([1])
    expect(valueOr({ status: 'loading' }, null)).toBeNull()
    expect(valueOr({ status: 'error', message: 'offline' }, 0)).toBe(0)
  })
})

describe('gamesAfterSync', () => {
  const answer = { connections: [], added: 0, changed: 0, skipped: false }
  const row = { id: 'g1', platform: 'lichess' as const, summary: { openingId: 'italian' } as GameSummary }
  const READY = { ready: true, behind: false }

  it('merges the rows the answer carries, with no read', () => {
    expect(gamesAfterSync({ ...answer, added: 1, games: [row] }, READY)).toBe('merge')
    expect(gamesAfterSync({ ...answer, changed: 1, games: [row] }, READY)).toBe('merge')
  })
  it('does nothing when the sync wrote no rows', () => {
    expect(gamesAfterSync({ ...answer, games: [] }, READY)).toBe('none')
  })
  it('reads on `reload`: more rows than the answer carries', () => {
    expect(gamesAfterSync({ ...answer, added: 201, reload: true }, READY)).toBe('read')
  })
  it('reads instead of merging while the games aren’t read, or a read of them is on its way (it may be from before the sync)', () => {
    expect(gamesAfterSync({ ...answer, added: 1, games: [row] }, { ready: false, behind: false })).toBe('read')
    expect(gamesAfterSync({ ...answer, games: [] }, { ready: false, behind: false })).toBe('none')
  })
  it('reads when the last reload failed: the games on show are behind an earlier sync', () => {
    expect(gamesAfterSync({ ...answer, games: [] }, { ready: true, behind: true })).toBe('read')
    expect(gamesAfterSync({ ...answer, added: 1, games: [row] }, { ready: true, behind: true })).toBe('read')
  })
  describe('an answer without the rows (a throttled one, or a server from before them): ticket 02’s rule', () => {
    it('reads nothing when the sync added and rewrote nothing', () => {
      expect(gamesAfterSync(answer, READY)).toBe('none')
    })
    it('reads for a throttled answer: another tab or device synced, and its games aren’t in this answer', () => {
      expect(gamesAfterSync({ ...answer, skipped: true }, READY)).toBe('read')
    })
    it('reads when games were added or rewritten', () => {
      expect(gamesAfterSync({ ...answer, added: 2 }, READY)).toBe('read')
      expect(gamesAfterSync({ ...answer, changed: 1 }, READY)).toBe('read')
    })
    it('reads for a server from before `changed` that did sync: it may have rewritten games', () => {
      expect(gamesAfterSync({ connections: [], added: 0, skipped: false }, READY)).toBe('read')
    })
  })
})
