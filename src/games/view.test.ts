import { describe, expect, it } from 'vitest'
import { gamesView } from './view'
import type { GamesViewInput } from './view'

const signedIn: GamesViewInput = { session: 'in', connections: 1, accountGames: 'done', games: 3 }

describe('gamesView', () => {
  it('without accounts or signed out: the one prompt, with the dashboard only over the browser’s bot games', () => {
    expect(gamesView({ session: 'off', connections: 0, accountGames: 'done', games: 0 })).toEqual({ state: 'off', dashboard: false })
    expect(gamesView({ session: 'off', connections: 0, accountGames: 'done', games: 2 })).toEqual({ state: 'off', dashboard: true })
    expect(gamesView({ session: 'out', connections: 0, accountGames: 'done', games: 0 })).toEqual({ state: 'out', dashboard: false })
    expect(gamesView({ session: 'out', connections: 0, accountGames: 'done', games: 1 })).toEqual({ state: 'out', dashboard: true })
  })

  it('loading while the session, the connections or the account’s games are still on their way, with no dashboard', () => {
    expect(gamesView({ session: 'loading', connections: 0, accountGames: 'done', games: 2 })).toEqual({ state: 'loading', dashboard: false })
    expect(gamesView({ ...signedIn, connections: 'loading' })).toEqual({ state: 'loading', dashboard: false })
    expect(gamesView({ ...signedIn, accountGames: 'loading' })).toEqual({ state: 'loading', dashboard: false })
  })

  it('a failed load is the error, whatever else is known, with the dashboard only over the games this browser still has', () => {
    expect(gamesView({ ...signedIn, accountGames: 'error', games: 0 })).toEqual({ state: 'error', dashboard: false })
    expect(gamesView({ ...signedIn, connections: 0, accountGames: 'error', games: 0 })).toEqual({ state: 'error', dashboard: false })
    expect(gamesView({ ...signedIn, accountGames: 'error', games: 2 })).toEqual({ state: 'error', dashboard: true })
  })

  it('a failed read of the connections is the error too, never “no site connected”', () => {
    expect(gamesView({ ...signedIn, connections: 'error', games: 0 })).toEqual({ state: 'error', dashboard: false })
    expect(gamesView({ ...signedIn, connections: 'error', accountGames: 'loading', games: 0 })).toEqual({ state: 'error', dashboard: false })
    expect(gamesView({ ...signedIn, connections: 'error', games: 2 })).toEqual({ state: 'error', dashboard: true })
  })

  it('no site connected: the pointer to the profile, with the dashboard if the account still has bot games', () => {
    expect(gamesView({ ...signedIn, connections: 0, games: 0 })).toEqual({ state: 'no-site', dashboard: false })
    expect(gamesView({ ...signedIn, connections: 0, games: 1 })).toEqual({ state: 'no-site', dashboard: true })
  })

  it('connected: empty with no games, else the dashboard', () => {
    expect(gamesView({ ...signedIn, games: 0 })).toEqual({ state: 'empty', dashboard: false })
    expect(gamesView(signedIn)).toEqual({ state: 'populated', dashboard: true })
  })
})
