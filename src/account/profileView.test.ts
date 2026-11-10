import { describe, expect, it } from 'vitest'
import type { Connection } from './connections'
import { canConnect, connectionRow, deleteConfirmed, disconnectText, syncWait } from './profileView'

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
    expect(disconnectText('lichess', 42)).toBe('This removes Lichess’s 42 games from e4pawn.')
    expect(disconnectText('chesscom', 1)).toBe('This removes Chess.com’s 1 game from e4pawn.')
    expect(disconnectText('chesscom', 0)).toBe('This removes Chess.com’s 0 games from e4pawn.')
  })

  it('says all of them when the count is unknown', () => {
    expect(disconnectText('lichess', null)).toBe('This removes all of Lichess’s games from e4pawn.')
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
