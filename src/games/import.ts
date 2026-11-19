import { AVAILABLE, OPENINGS } from '../openings'
import type { OpeningId } from '../openings'
import type { GameSummary } from '../progress/progress'
import type { OpeningTree } from '../tree/types'
import { walkGame, walkStored } from './match'
import type { SiteGame, Walk } from './match'
import { FIRST_SYNC_DAYS } from './sync'

/** What an import found: the matched games by id, and the counts for the status line. */
export interface ImportResult {
  games: Record<string, GameSummary>
  fetched: number
  matched: number
}

const available = OPENINGS.filter((o) => (AVAILABLE as readonly string[]).includes(o.id))

/** The opening trees a run of games needs, each loaded once, on first use. */
function lazyTrees(loadTree: (id: OpeningId) => Promise<OpeningTree>): (walk: Walk) => Promise<OpeningTree> {
  const trees = new Map<OpeningId, Promise<OpeningTree>>()
  return (walk) => {
    let tree = trees.get(walk.opening.id)
    if (tree === undefined) {
      tree = loadTree(walk.opening.id)
      trees.set(walk.opening.id, tree)
    }
    return tree
  }
}

/** Matches fetched games against the openings they belong to, each replayed once, loading each opening's tree once. */
export async function matchAll(
  played: SiteGame[],
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  source: GameSummary['source'] = 'lichess',
): Promise<ImportResult> {
  const treeOf = lazyTrees(loadTree)
  const games: Record<string, GameSummary> = {}
  for (const game of played) {
    const walk = walkGame(game, available)
    if (walk === null) continue
    const summary = walk.summary(await treeOf(walk), source)
    if (summary !== null) games[game.id] = summary
  }
  return { games, fetched: played.length, matched: Object.keys(games).length }
}

/** A game as the account's table holds it. The summary is jsonb: any app version may have written it. */
export interface StoredGame {
  id: string
  summary: GameSummary
}

/** A stored summary a re-match can read: an object with a time (anything else is left as it is, and stops nothing). */
const readable = (summary: GameSummary | null): summary is GameSummary => summary !== null && typeof summary === 'object' && Number.isFinite(summary.playedAt)
const hasMoves = (summary: GameSummary): boolean => Array.isArray(summary.moves) && summary.moves.length > 0

/**
 * Whether a re-match can't serve these stored games, so their site must be read again (fast-sync 06): one of
 * them inside the first-sync window was stored without its moves. An older one the site read wouldn't reach
 * either, so it doesn't count.
 */
export function rereadNeeded(stored: StoredGame[], now: number): boolean {
  const floor = now - FIRST_SYNC_DAYS * 86_400_000
  return stored.some((g) => readable(g.summary) && !hasMoves(g.summary) && g.summary.playedAt >= floor)
}

/** JSON with every object's keys in order, so two summaries compare whatever order their keys came back in. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v,
  )

/**
 * The re-match (fast-sync 06): each stored game matched again from what its summary holds (side, moves, result,
 * time, ratings), its opening detected again from the moves, with nothing asked of its site. Answers the
 * summaries that differ from the stored ones, by id: the ones to rewrite. A game stored without moves, or in no
 * opening now, is not among them, so it stays as it is. The summaries are the ones `matchAll` gives the same games.
 */
export async function rematchAll(
  stored: StoredGame[],
  loadTree: (id: OpeningId) => Promise<OpeningTree>,
  source: GameSummary['source'],
): Promise<Record<string, GameSummary>> {
  const treeOf = lazyTrees(loadTree)
  const changed: Record<string, GameSummary> = {}
  for (const { id, summary: was } of stored) {
    if (!readable(was) || !hasMoves(was)) continue
    const game = { id, playedAt: was.playedAt, side: was.side, rating: null, moves: was.moves!, result: was.result, speed: was.speed, clock: was.clock, ratings: was.ratings }
    const walk = walkStored(game, available)
    if (walk === null) continue
    const summary = walk.summary(await treeOf(walk), source)
    if (summary !== null && canonical(summary) !== canonical(was)) changed[id] = summary
  }
  return changed
}
