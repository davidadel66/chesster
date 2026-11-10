import { describe, expect, it } from 'vitest'
import type { Connection } from './connections'
import { connectionRow, deleteConfirmed, disconnectText } from './profileView'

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
