import { describe, expect, it } from 'vitest'
import { gamesView } from './view'
import type { GamesViewInput } from './view'

const signedIn: GamesViewInput = { session: 'in', connections: 1, accountGames: 'done', games: 3 }

describe('gamesView', () => {
  it('without accounts or signed out: the one prompt, with the analysis only when there are games (signed out, never)', () => {
    expect(gamesView({ session: 'off', connections: 0, accountGames: 'done', games: 0 })).toEqual({ state: 'off', analysis: false })
    expect(gamesView({ session: 'off', connections: 0, accountGames: 'done', games: 2 })).toEqual({ state: 'off', analysis: true })
    expect(gamesView({ session: 'out', connections: 0, accountGames: 'done', games: 0 })).toEqual({ state: 'out', analysis: false })
    expect(gamesView({ session: 'out', connections: 0, accountGames: 'done', games: 1 })).toEqual({ state: 'out', analysis: true })
  })

  it('loading while the session, the connections or the account’s games are still on their way, with no analysis', () => {
    expect(gamesView({ session: 'loading', connections: 0, accountGames: 'done', games: 2 })).toEqual({ state: 'loading', analysis: false })
    expect(gamesView({ ...signedIn, connections: 'loading' })).toEqual({ state: 'loading', analysis: false })
    expect(gamesView({ ...signedIn, accountGames: 'loading' })).toEqual({ state: 'loading', analysis: false })
  })

  it('a failed load is the error, whatever else is known, with the analysis over the games already loaded', () => {
    expect(gamesView({ ...signedIn, accountGames: 'error', games: 0 })).toEqual({ state: 'error', analysis: false })
    expect(gamesView({ ...signedIn, connections: 0, accountGames: 'error', games: 0 })).toEqual({ state: 'error', analysis: false })
    expect(gamesView({ ...signedIn, accountGames: 'error', games: 2 })).toEqual({ state: 'error', analysis: true })
  })

  it('a failed read of the connections is the error too, never “no site connected”', () => {
    expect(gamesView({ ...signedIn, connections: 'error', games: 0 })).toEqual({ state: 'error', analysis: false })
    expect(gamesView({ ...signedIn, connections: 'error', accountGames: 'loading', games: 0 })).toEqual({ state: 'error', analysis: false })
    expect(gamesView({ ...signedIn, connections: 'error', games: 2 })).toEqual({ state: 'error', analysis: true })
  })

  it('no site connected: the pointer to the profile, with the analysis if the account still has games', () => {
    expect(gamesView({ ...signedIn, connections: 0, games: 0 })).toEqual({ state: 'no-site', analysis: false })
    expect(gamesView({ ...signedIn, connections: 0, games: 1 })).toEqual({ state: 'no-site', analysis: true })
  })

  it('connected: empty with no games, else the analysis', () => {
    expect(gamesView({ ...signedIn, games: 0 })).toEqual({ state: 'empty', analysis: false })
    expect(gamesView(signedIn)).toEqual({ state: 'populated', analysis: true })
  })
})
