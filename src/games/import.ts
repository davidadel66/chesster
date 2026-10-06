import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningId } from '../openings'
import type { GameSummary } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { fetchGames } from './lichess'
import { matchGame, openingOf } from './match'
import type { PlayedGame } from './match'

/** What an import found: the matched games by id, and the counts for the status line. */
export interface ImportResult {
  games: Record<string, GameSummary>
  fetched: number
  matched: number
}

const available = OPENINGS.filter((o) => (AVAILABLE as readonly string[]).includes(o.id))

/** Matches fetched games against the openings they belong to, loading each opening's tree once. */
export async function matchAll(
  played: PlayedGame[],
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  source: GameSummary['source'] = 'lichess',
): Promise<ImportResult> {
  const trees = new Map<OpeningId, Promise<OpeningTree>>()
  const games: Record<string, GameSummary> = {}
  for (const game of played) {
    const opening = openingOf(game, available)
    if (opening === null) continue
    let tree = trees.get(opening.id)
    if (tree === undefined) {
      tree = loadTree(opening.id)
      trees.set(opening.id, tree)
    }
    games[game.id] = matchGame(game, await tree, source)
  }
  return { games, fetched: played.length, matched: Object.keys(games).length }
}

/** Imports your recent Lichess games (after `since`) and matches them; throws a LichessError on failure. */
export async function importGames(
  username: string,
  since: number | null,
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  fetchImpl: typeof fetch = fetch,
): Promise<ImportResult> {
  const played = await fetchGames(username, since, fetchImpl)
  return matchAll(played, loadTree)
}
