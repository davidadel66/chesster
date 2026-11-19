import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningId } from '../openings'
import type { GameSummary } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { walkGame } from './match'
import type { SiteGame } from './match'

/** What an import found: the matched games by id, and the counts for the status line. */
export interface ImportResult {
  games: Record<string, GameSummary>
  fetched: number
  matched: number
}

const available = OPENINGS.filter((o) => (AVAILABLE as readonly string[]).includes(o.id))

/** Matches fetched games against the openings they belong to, each replayed once, loading each opening's tree once. */
export async function matchAll(
  played: SiteGame[],
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  source: GameSummary['source'] = 'lichess',
): Promise<ImportResult> {
  const trees = new Map<OpeningId, Promise<OpeningTree>>()
  const games: Record<string, GameSummary> = {}
  for (const game of played) {
    const walk = walkGame(game, available)
    if (walk === null) continue
    let tree = trees.get(walk.opening.id)
    if (tree === undefined) {
      tree = loadTree(walk.opening.id)
      trees.set(walk.opening.id, tree)
    }
    const summary = walk.summary(await tree, source)
    if (summary !== null) games[game.id] = summary
  }
  return { games, fetched: played.length, matched: Object.keys(games).length }
}
