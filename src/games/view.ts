import type { Session } from '../account/session'

/**
 * What the Games page shows (`#/games`): exactly one state block, and whether the dashboard follows it. Pure;
 * the page passes what it knows so far.
 */
export type GamesState = 'off' | 'out' | 'loading' | 'error' | 'no-site' | 'empty' | 'populated'

export interface GamesViewInput {
  session: Session['status']
  connections: number | 'loading' | 'error' // the account's connected sites (signed in), or a failed read
  accountGames: 'loading' | 'error' | 'done' // the account's games (signed in); 'error' only before any load landed
  games: number // every game the dashboard would show: the account's and the browser's bot games
}

export function gamesView({ session, connections, accountGames, games }: GamesViewInput): { state: GamesState; dashboard: boolean } {
  if (session === 'loading') return { state: 'loading', dashboard: false }
  if (session === 'off' || session === 'out') return { state: session, dashboard: games > 0 }
  if (accountGames === 'error' || connections === 'error') return { state: 'error', dashboard: games > 0 }
  if (connections === 'loading' || accountGames === 'loading') return { state: 'loading', dashboard: false }
  if (connections === 0) return { state: 'no-site', dashboard: games > 0 }
  return games === 0 ? { state: 'empty', dashboard: false } : { state: 'populated', dashboard: true }
}
