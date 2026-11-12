import { Chess } from 'chess.js'
import { toLichessScale } from '../level/convert'
import { bandForRating } from '../level/level'
import type { BandId, OpeningConfig, Side } from '../openings'
import type { GameOutcome, GameRatings, GameSpeed, GameSummary, LeftFirst, NeededMove } from '../progress/progress'
import { moveKey, positionKey } from '../tree/annotations'
import { moveLabel, playUci } from '../tree/format'
import type { BandTree, OpeningTree, TreeNode } from '../tree/types'

/**
 * Matching a game you played against the trees (gamification spec "Your games"): which opening it belongs
 * to, and how far it stayed in the book. Pure; positions are compared by key, so a transposition into a tree
 * position counts as being in book.
 */
export interface PlayedGame {
  id: string
  playedAt: number
  side: Side // the side you played
  rating: number | null // your rating in the game, when known
  moves: string[] // standard UCI from the initial position
  result: GameOutcome
  speed?: GameSpeed | null // the imports read these from the site; a bot game has none
  clock?: string | null // "initial+increment" in seconds
  ratings?: GameRatings
}

/**
 * The level a game is matched at: your rating in it, on Lichess's scale (a Chess.com rating converted by the
 * game's speed), or the default level without one. A bot game's rating is its level's bot rating, already on
 * Lichess's scale. Each game is matched at its own rating's level, not your current one (auto-level decisions).
 */
function gameBand(game: PlayedGame, source: GameSummary['source']): BandId {
  if (game.rating === null) return bandForRating(null)
  if (source === 'bot') return bandForRating(game.rating)
  // A game without a known speed converts as rapid: a Lichess one passes through anyway, and a Chess.com one
  // always has a speed today (its importer keeps blitz, rapid and classical only).
  return bandForRating(toLichessScale(source, game.speed ?? 'rapid', game.rating))
}

/** The position keys after 0, 1, …, n plies of `moves`, and the FEN at each. */
function positionsAlong(moves: string[]): { keys: string[]; fens: string[] } {
  const chess = new Chess()
  const keys = [positionKey(chess.fen())]
  const fens = [chess.fen()]
  for (const uci of moves) {
    try {
      playUci(chess, uci)
    } catch {
      break // an illegal move ends what we can follow
    }
    keys.push(positionKey(chess.fen()))
    fens.push(chess.fen())
  }
  return { keys, fens }
}

const trunkKeys = new Map<string, string>()
/** The position key after an opening's trunk (cached per opening). */
function trunkEndKey(opening: { id: string; trunk: string[] }): string {
  const cached = trunkKeys.get(opening.id)
  if (cached !== undefined) return cached
  const chess = new Chess()
  for (const uci of opening.trunk) playUci(chess, uci)
  const key = positionKey(chess.fen())
  trunkKeys.set(opening.id, key)
  return key
}

/**
 * The opening a game belongs to among `openings`: one you play as the game's side whose trunk the game has
 * reached after the trunk's plies (by position, so move orders may differ); the longest trunk wins, ties by
 * list order. Null when none matches.
 */
export function openingOf(game: Pick<PlayedGame, 'side' | 'moves'>, openings: OpeningConfig[]): OpeningConfig | null {
  const { keys } = positionsAlong(game.moves)
  let best: OpeningConfig | null = null
  for (const o of openings) {
    if (o.learner !== game.side || keys.length < o.trunk.length + 1) continue
    if (keys[o.trunk.length] !== trunkEndKey(o)) continue
    if (best === null || o.trunk.length > best.trunk.length) best = o
  }
  return best
}

/** The position before each node's taught move, by key; and the positions where a line ends without one. */
function indexBand(tree: OpeningTree, band: BandTree): { taught: Map<string, TreeNode>; ends: Set<string> } {
  const taught = new Map<string, TreeNode>()
  const ends = new Set<string>()
  const root = band.nodes[band.rootId]
  if (root.learnerMove) taught.set(trunkEndKey({ id: tree.openingId, trunk: tree.trunk }), root)
  for (const node of Object.values(band.nodes)) {
    if (node.parentId === null || node.opponentMove === null) continue
    const chess = new Chess(band.nodes[node.parentId].fen)
    playUci(chess, node.opponentMove.uci)
    const before = positionKey(chess.fen())
    if (node.learnerMove) taught.set(before, node)
    else ends.add(before)
  }
  return { taught, ends }
}

const sanOf = (fen: string, uci: string): string => playUci(new Chess(fen), uci).san

/**
 * Walks a game through the opening's tree at the game's level: the taught moves it needed, how many plies
 * stayed in book, and who left first, where, and with what.
 */
export function matchGame(game: PlayedGame, tree: OpeningTree, source: GameSummary['source']): GameSummary {
  const bandId = gameBand(game, source)
  const band = tree.bands.find((b) => b.bandId === bandId) ?? tree.bands[0]
  const { taught, ends } = indexBand(tree, band)
  const { keys, fens } = positionsAlong(game.moves)
  const needed: NeededMove[] = []
  const base = {
    source,
    playedAt: game.playedAt,
    openingId: tree.openingId,
    side: game.side,
    bandId: band.bandId,
    result: game.result,
    needed,
    moves: game.moves, // kept for every game, so a hotspot's popup can replay it (gamification 07)
    speed: game.speed ?? null,
    clock: game.clock ?? null,
    ratings: game.ratings ?? { white: null, black: null },
  }
  const stop = (
    ply: number,
    leftFirst: LeftFirst,
    at: { node: TreeNode | null; playedSan: string | null; taughtSan: string | null },
  ): GameSummary => ({
    ...base,
    inBookPlies: ply,
    leftFirst,
    atKey: leftFirst === 'line-ended' ? null : keys[ply],
    atPly: leftFirst === 'line-ended' ? null : ply,
    playedSan: at.playedSan,
    taughtSan: at.taughtSan,
    nodeId: leftFirst === 'line-ended' ? null : (at.node?.id ?? null),
  })
  const none = { node: null, playedSan: null, taughtSan: null }

  // Your trunk moves count as your moves (progress spec: "my trunk moves count as my moves").
  for (let ply = 0; ply < tree.trunk.length; ply++) {
    if (ply % 2 === 0 ? game.side === 'white' : game.side === 'black') {
      needed.push({ key: moveKey(fens[ply], tree.trunk[ply]), label: moveLabel(ply, tree.trunkSan[ply]) })
    }
  }

  let node: TreeNode = band.nodes[band.rootId]
  for (let ply = tree.trunk.length; ; ply++) {
    if (ply >= keys.length - 1) return stop(Math.min(ply, keys.length - 1), 'line-ended', none) // the game ended in book
    const toMove: Side = ply % 2 === 0 ? 'white' : 'black'
    if (toMove === game.side) {
      const here = taught.get(keys[ply])
      if (!here?.learnerMove) return stop(ply, 'line-ended', none)
      node = here
      needed.push({ key: moveKey(fens[ply], here.learnerMove.uci), label: moveLabel(ply, here.learnerMove.san) })
      if (game.moves[ply] !== here.learnerMove.uci) {
        return stop(ply, 'you', { node: here, playedSan: sanOf(fens[ply], game.moves[ply]), taughtSan: here.learnerMove.san })
      }
    } else {
      if (node.children.length === 0) return stop(ply, 'line-ended', none)
      const after = keys[ply + 1]
      if (!taught.has(after) && !ends.has(after)) {
        return stop(ply, 'opponent', { node, playedSan: sanOf(fens[ply], game.moves[ply]), taughtSan: null })
      }
    }
  }
}

