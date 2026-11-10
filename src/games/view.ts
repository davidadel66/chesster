import type { Session } from '../account/session'

/**
 * What the Games page shows (`#/games`): exactly one state block, and whether the analysis follows it. Pure;
 * the page passes what it knows so far.
 */
export type GamesState = 'off' | 'out' | 'loading' | 'error' | 'no-site' | 'empty' | 'populated'

export interface GamesViewInput {
  session: Session['status']
  connections: number | 'loading' | 'error' // the account's connected sites (signed in), or a failed read
  accountGames: 'loading' | 'error' | 'done' // the account's games (signed in); 'error' only before any load landed
  games: number // the account's games the analysis is over (bot games aren't on the page)
}

export function gamesView({ session, connections, accountGames, games }: GamesViewInput): { state: GamesState; analysis: boolean } {
  if (session === 'loading') return { state: 'loading', analysis: false }
  if (session === 'off' || session === 'out') return { state: session, analysis: games > 0 }
  if (accountGames === 'error' || connections === 'error') return { state: 'error', analysis: games > 0 }
  if (connections === 'loading' || accountGames === 'loading') return { state: 'loading', analysis: false }
  if (connections === 0) return { state: 'no-site', analysis: games > 0 }
  return games === 0 ? { state: 'empty', analysis: false } : { state: 'populated', analysis: true }
}
