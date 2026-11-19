import { describe, expect, it } from 'vitest'
import { ANALYSIS_VERSION } from '../analysis/derive'
import { ANALYSIS_ENGINE } from '../analysis/queue'
import type { AnalysisRow } from '../analysis/queue'
import { emptyProgress } from '../progress/progress'
import type { GameSummary } from '../progress/progress'
import type { Connection } from './connections'
import { canConnect, chesscomNameProblem, connectionRow, deleteConfirmed, disconnectText, displayName, emailProblem, memberSince, profileStats, siteGames, syncWait } from './profileView'

const lichess: Connection = { platform: 'lichess', username: 'DavidOnLichess', verified: true, last_synced_at: null, last_error: null }
const synced: Connection = { ...lichess, last_synced_at: '2026-11-09T10:00:00Z' }

describe('connectionRow', () => {
  it('is loading while the connections are read, whatever the row is doing', () => {
    expect(connectionRow({ status: 'loading' }, 'lichess', 'idle')).toEqual({ state: 'loading' })
  })

  it('carries the read error', () => {
    expect(connectionRow({ status: 'error', message: 'the database is unavailable' }, 'chesscom', 'idle')).toEqual({
      state: 'error',
      message: 'the database is unavailable',
    })
  })

  it('is not connected when the site has no row, connecting while the connect call runs', () => {
    expect(connectionRow({ status: 'done', connections: [lichess] }, 'chesscom', 'idle')).toEqual({ state: 'not-connected', connecting: false })
    expect(connectionRow({ status: 'done', connections: [] }, 'chesscom', 'connecting')).toEqual({ state: 'not-connected', connecting: true })
  })

  it('is connected with the site’s row; the games link once it has synced', () => {
    expect(connectionRow({ status: 'done', connections: [lichess] }, 'lichess', 'idle')).toEqual({
      state: 'connected',
      connection: lichess,
      syncing: false,
      gamesLink: false,
    })
    expect(connectionRow({ status: 'done', connections: [synced] }, 'lichess', 'syncing')).toEqual({
      state: 'connected',
      connection: synced,
      syncing: true,
      gamesLink: true,
    })
  })

  it('a site just connected shows the connect call’s row until the connections reload', () => {
    expect(connectionRow({ status: 'done', connections: [] }, 'lichess', 'syncing', lichess)).toEqual({
      state: 'connected',
      connection: lichess,
      syncing: true,
      gamesLink: false,
    })
    expect(connectionRow({ status: 'done', connections: [synced] }, 'lichess', 'idle', lichess), 'the read row wins').toMatchObject({ connection: synced })
  })

  it('a site just disconnected reads as not connected even while the read still has it', () => {
    expect(connectionRow({ status: 'done', connections: [synced] }, 'lichess', 'idle', 'gone')).toEqual({ state: 'not-connected', connecting: false })
    expect(connectionRow({ status: 'done', connections: [synced] }, 'lichess', 'disconnecting')).toMatchObject({ state: 'connected', syncing: false })
  })

  it('no games link after a sync that failed', () => {
    const failed = { ...synced, last_error: 'Chess.com did not answer' }
    expect(connectionRow({ status: 'done', connections: [failed] }, 'lichess', 'idle')).toMatchObject({ state: 'connected', gamesLink: false })
  })
})

describe('canConnect', () => {
  it('only when loaded, not connected and idle', () => {
    expect(canConnect({ state: 'not-connected', connecting: false })).toBe(true)
    expect(canConnect({ state: 'not-connected', connecting: true })).toBe(false)
    expect(canConnect({ state: 'loading' })).toBe(false)
    expect(canConnect({ state: 'error', message: 'x' })).toBe(false)
  })
})

describe('syncWait', () => {
  const now = Date.parse('2026-11-09T10:01:00Z')
  it('counts down from the newest sync of any site', () => {
    expect(syncWait([{ last_synced_at: '2026-11-09T10:00:15Z' }, { last_synced_at: '2026-11-09T09:00:00Z' }], now)).toBe(15_000)
  })
  it('is zero when nothing synced within the minute, or nothing synced yet', () => {
    expect(syncWait([{ last_synced_at: '2026-11-09T09:59:00Z' }], now)).toBe(0)
    expect(syncWait([{ last_synced_at: null }], now)).toBe(0)
  })
  it('never waits more than the minute (a server clock ahead of ours)', () => {
    expect(syncWait([{ last_synced_at: '2026-11-09T10:05:00Z' }], now)).toBe(60_000)
  })
})

describe('disconnectText', () => {
  it('names the site and counts its games', () => {
    expect(disconnectText('lichess', 42)).toBe('This removes Lichess’s 42 games from chesster.')
    expect(disconnectText('chesscom', 1)).toBe('This removes Chess.com’s 1 game from chesster.')
    expect(disconnectText('chesscom', 0)).toBe('This removes Chess.com’s 0 games from chesster.')
  })

  it('says all of them when the count is unknown', () => {
    expect(disconnectText('lichess', null)).toBe('This removes all of Lichess’s games from chesster.')
  })
})

describe('deleteConfirmed', () => {
  it('wants the word delete, in any case, spaces around it ignored', () => {
    expect(deleteConfirmed('delete')).toBe(true)
    expect(deleteConfirmed('  DELETE ')).toBe(true)
    expect(deleteConfirmed('')).toBe(false)
    expect(deleteConfirmed('delet')).toBe(false)
    expect(deleteConfirmed('delete it')).toBe(false)
  })
})

describe('the player card', () => {
  const NOW = new Date(2026, 10, 10, 15, 0).getTime()

  it('names the player by their account name, else the email’s local part', () => {
    expect(displayName({ name: '  David Boktor ', email: 'david@example.com' })).toBe('David Boktor')
    expect(displayName({ name: null, email: 'david@example.com' })).toBe('david')
    expect(displayName({ name: '', email: null })).toBe('You')
  })

  it('says since when, from the account’s creation', () => {
    expect(memberSince('2026-03-04T10:00:00Z', NOW)).toBe('Since Mar 2026')
    expect(memberSince(new Date(2026, 10, 10, 9, 0).toISOString(), NOW)).toBe('Since today')
    expect(memberSince(null, NOW)).toBeNull()
    expect(memberSince('not a date', NOW)).toBeNull()
  })

  it('counts the streak, the Known moves, the openings practised and the last 28 days', () => {
    const p = emptyProgress()
    p.moves = {
      a: { state: 'known', clean: 3, due: '2026-12-01', last: NOW },
      b: { state: 'learning', clean: 1, due: '2026-11-11', last: NOW },
      c: { state: 'known', clean: 4, due: '2026-12-01', last: NOW },
    }
    // The French was opened in Practice (indexed) but never reviewed: it doesn't count.
    const entry = (moves: string[]) => ({ moves, punishes: [] })
    p.openingIndex = { italian: entry(['a', 'b']), french: entry(['z']), scotch: entry(['c']), dutch: entry([]) }
    p.days = {
      '2026-11-10': { reviews: 20, goal: 20 },
      '2026-11-09': { reviews: 25, goal: 20 },
      '2026-11-08': { reviews: 3, goal: 20 },
      '2026-10-13': { reviews: 30, goal: 20 }, // 28 days back: just outside the grid (today and the 27 days before it)
    }
    const stats = profileStats(p, NOW)
    expect(stats.streak).toBe(2)
    expect(stats.known).toBe(2)
    expect(stats.openings).toBe(2)
    expect(stats.days).toHaveLength(28)
    expect(stats.days[0]).toEqual({ date: '2026-10-14', reviews: 0, met: false })
    expect(stats.days.at(-1)).toEqual({ date: '2026-11-10', reviews: 20, met: true })
    expect(stats.days.at(-3)).toEqual({ date: '2026-11-08', reviews: 3, met: false })
    expect(stats.days.filter((d) => d.reviews > 0)).toHaveLength(3)
  })
})

describe('the sign-in and connect fields', () => {
  it('checks an email before a link is sent', () => {
    expect(emailProblem('')).toBe('Enter your email')
    expect(emailProblem('david')).toBe('Enter a valid email')
    expect(emailProblem('david@example')).toBe('Enter a valid email')
    expect(emailProblem(' david@example.com ')).toBeNull()
  })

  it('checks a Chess.com username’s shape as the server does (2–30 letters, digits, _ or -)', () => {
    expect(chesscomNameProblem('')).toBeNull()
    expect(chesscomNameProblem('davidb')).toBeNull()
    expect(chesscomNameProblem(' Dav_id-B ')).toBeNull()
    expect(chesscomNameProblem('d')).toBe('2–30 letters, digits, _ or -')
    expect(chesscomNameProblem('david b')).toBe('2–30 letters, digits, _ or -')
  })
})

describe('siteGames', () => {
  const g = (source: GameSummary['source'], moves?: string[]) => ({ source, playedAt: 1, moves, inBookPlies: 2 }) as GameSummary
  it('counts a site’s games and how many of its analysable ones are analysed', () => {
    const games = { a: g('lichess', ['e2e4', 'e7e5']), b: g('lichess', ['d2d4']), c: g('lichess'), d: g('chesscom', ['e2e4']), e: g('bot', ['e2e4']) }
    const row = { engine: ANALYSIS_ENGINE, version: ANALYSIS_VERSION, evals: [{}, {}, {}], best: [null, null, null], stages: { book: 2 } } as unknown as AnalysisRow
    expect(siteGames(games, { a: row }, 'lichess')).toEqual({ games: 3, analysed: 1, analysable: 2 })
    expect(siteGames(games, {}, 'chesscom')).toEqual({ games: 1, analysed: 0, analysable: 1 })
  })
})
