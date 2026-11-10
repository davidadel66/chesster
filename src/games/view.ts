/**
 * What the Games page shows (`#/games`): exactly one state block, and whether the dashboard follows it. Pure;
 * the page passes what it knows so far.
 */
export type GamesState = 'off' | 'out' | 'loading' | 'error' | 'no-site' | 'empty' | 'populated'

export interface GamesViewInput {
  session: 'off' | 'loading' | 'out' | 'in'
  connections: number | 'loading' // the account's connected sites (signed in)
  accountGames: 'loading' | 'error' | 'done' // the account's games (signed in)
  games: number // every game the dashboard would show: the account's and the browser's bot games
}

export function gamesView({ session, connections, accountGames, games }: GamesViewInput): { state: GamesState; dashboard: boolean } {
  if (session === 'loading') return { state: 'loading', dashboard: false }
  if (session === 'off' || session === 'out') return { state: session, dashboard: games > 0 }
  if (accountGames === 'error') return { state: 'error', dashboard: false }
  if (connections === 'loading' || accountGames === 'loading') return { state: 'loading', dashboard: false }
  if (connections === 0) return { state: 'no-site', dashboard: games > 0 }
  return games === 0 ? { state: 'empty', dashboard: false } : { state: 'populated', dashboard: true }
}
