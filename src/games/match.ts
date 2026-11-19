import { Chess } from 'chess.js'
import type { OpeningConfig, Side } from '../openings'
import type { GameOutcome, GameRatings, GameSpeed, GameSummary, LeftFirst, NeededMove } from '../progress/progress'
import { moveKey, positionKey } from '../tree/annotations'
import { moveLabel, playUci } from '../tree/format'
import { oneTree } from '../tree/types'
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
  rating: number | null // your rating in the game, when known (the matcher doesn't read it: one tree for every rating)
  moves: string[] // standard UCI from the initial position
  result: GameOutcome
  speed?: GameSpeed | null // the imports read these from the site; a bot game has none
  clock?: string | null // "initial+increment" in seconds
  ratings?: GameRatings
}

/**
 * A game as a site hands it over: its moves still in SAN, not replayed. `whole` (Chess.com's PGN): a game with a
 * move that can't be played is no game at all, as chess.js's PGN reader had it; otherwise (Lichess) the moves
 * stop at the first one that can't be played.
 */
export interface SiteGame extends Omit<PlayedGame, 'moves'> {
  sans: string[]
  whole?: boolean
}

/** How many plies the matcher has played on a board, for the tests and the bench (one replay per game). */
export const walkCount = { plies: 0 }

/**
 * One game on one board, played forward only as far as asked: `reach` plays up to a ply and keeps each position
 * it passes (FEN and key, by plies played); `finish` plays the rest for the moves alone. An illegal move ends
 * what can be followed.
 */
interface Replay {
  keys: string[]
  fens: string[]
  ucis: string[] // the moves played so far, standard UCI
  sans: string[]
  broken: boolean // stopped at a move that can't be played
  reach(ply: number): boolean
  finish(): void
}

function replayOf(tokens: string[], notation: 'san' | 'uci'): Replay {
  const chess = new Chess()
  const fens = [chess.fen()]
  const replay: Replay = { keys: [positionKey(fens[0])], fens, ucis: [], sans: [], broken: false, reach, finish }
  function step(): boolean {
    const token = tokens[replay.ucis.length]
    if (replay.broken || token === undefined) return false
    try {
      const move = notation === 'san' ? chess.move(token) : playUci(chess, token)
      replay.ucis.push(notation === 'san' ? move.from + move.to + (move.promotion ?? '') : token)
      replay.sans.push(move.san)
    } catch {
      replay.broken = true
      return false
    }
    walkCount.plies++
    return true
  }
  function reach(ply: number): boolean {
    while (replay.ucis.length < ply && step()) {
      const fen = chess.fen()
      fens.push(fen)
      replay.keys.push(positionKey(fen))
    }
    return replay.ucis.length >= ply
  }
  function finish(): void {
    while (step());
  }
  return replay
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
  return openingAlong(replayOf(game.moves, 'uci'), game.side, openings)
}

/** `openingOf` on a replay: plays no further than the longest trunk you could be in. */
function openingAlong(replay: Replay, side: Side, openings: OpeningConfig[]): OpeningConfig | null {
  let longest = 0
  for (const o of openings) if (o.learner === side) longest = Math.max(longest, o.trunk.length)
  replay.reach(longest)
  const { keys } = replay
  let best: OpeningConfig | null = null
  for (const o of openings) {
    if (o.learner !== side || keys.length < o.trunk.length + 1) continue
    if (keys[o.trunk.length] !== trunkEndKey(o)) continue
    if (best === null || o.trunk.length > best.trunk.length) best = o
  }
  return best
}

interface TreeIndex {
  band: BandTree
  taught: Map<string, TreeNode> // the position before each node's taught move, by key
  ends: Set<string> // the positions where a line ends without one
}
const indexes = new WeakMap<OpeningTree, TreeIndex>()

/** A tree's index of taught positions and line ends, built once per tree object. */
export function treeIndex(tree: OpeningTree): TreeIndex {
  let index = indexes.get(tree)
  if (index === undefined) {
    index = indexBand(tree, oneTree(tree))
    indexes.set(tree, index)
  }
  return index
}

function indexBand(tree: OpeningTree, band: BandTree): TreeIndex {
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
  return { band, taught, ends }
}

/**
 * Walks a game through the opening's one tree (whatever the ratings): the taught moves it needed, how many plies
 * stayed in book, and who left first, where, and with what.
 */
export function matchGame(game: PlayedGame, tree: OpeningTree, source: GameSummary['source']): GameSummary {
  return { ...bookWalk(replayOf(game.moves, 'uci'), game, tree, source), moves: game.moves }
}

/** A site's game found in one of `openings`: `summary` finishes the same replay against that opening's tree. */
export interface Walk {
  opening: OpeningConfig
  /** Null for a `whole` game with a move that can't be played. */
  summary(tree: OpeningTree, source: GameSummary['source']): GameSummary | null
}

/**
 * A site's game, replayed once: its opening is decided after the longest trunk's plies (null, and no further
 * play, when it's in none); `summary` then follows the book, keeping positions only that far, and plays the rest
 * for the game's stored moves. The results are `openingOf`'s and `matchGame`'s.
 */
export function walkGame(game: SiteGame, openings: OpeningConfig[]): Walk | null {
  const replay = replayOf(game.sans, 'san')
  const opening = openingAlong(replay, game.side, openings)
  if (opening === null) return null
  return {
    opening,
    summary(tree, source) {
      const summary = bookWalk(replay, game, tree, source)
      replay.finish()
      if (game.whole && replay.broken) return null
      return { ...summary, moves: replay.ucis }
    },
  }
}

/**
 * A stored game, its moves already standard UCI (the re-match, fast-sync 06): the same opening and summary
 * `walkGame` gave it when it came from its site, played only as far as its book goes; the moves stay as stored.
 */
export function walkStored(game: PlayedGame, openings: OpeningConfig[]): Walk | null {
  const replay = replayOf(game.moves, 'uci')
  const opening = openingAlong(replay, game.side, openings)
  if (opening === null) return null
  return { opening, summary: (tree, source) => ({ ...bookWalk(replay, game, tree, source), moves: game.moves }) }
}

/** The summary of a game on `replay`, but for its `moves` (empty here: the callers set them). */
function bookWalk(replay: Replay, game: Omit<PlayedGame, 'moves'>, tree: OpeningTree, source: GameSummary['source']): GameSummary {
  const { band, taught, ends } = treeIndex(tree)
  const { keys, fens } = replay
  const needed: NeededMove[] = []
  const base = {
    source,
    playedAt: game.playedAt,
    openingId: tree.openingId,
    side: game.side,
    result: game.result,
    needed,
    moves: [] as string[], // the callers' to fill: kept for every game, so a hotspot's popup can replay it (gamification 07)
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
  replay.reach(tree.trunk.length)
  for (let ply = 0; ply < tree.trunk.length; ply++) {
    if (ply % 2 === 0 ? game.side === 'white' : game.side === 'black') {
      needed.push({ key: moveKey(fens[ply], tree.trunk[ply]), label: moveLabel(ply, tree.trunkSan[ply]) })
    }
  }

  let node: TreeNode = band.nodes[band.rootId]
  for (let ply = tree.trunk.length; ; ply++) {
    // The game's move from here must be playable; otherwise the game ended in book.
    if (!replay.reach(ply + 1)) return stop(Math.min(ply, replay.ucis.length), 'line-ended', none)
    const toMove: Side = ply % 2 === 0 ? 'white' : 'black'
    if (toMove === game.side) {
      const here = taught.get(keys[ply])
      if (!here?.learnerMove) return stop(ply, 'line-ended', none)
      node = here
      needed.push({ key: moveKey(fens[ply], here.learnerMove.uci), label: moveLabel(ply, here.learnerMove.san) })
      if (replay.ucis[ply] !== here.learnerMove.uci) {
        return stop(ply, 'you', { node: here, playedSan: replay.sans[ply], taughtSan: here.learnerMove.san })
      }
    } else {
      if (node.children.length === 0) return stop(ply, 'line-ended', none)
      const after = keys[ply + 1]
      if (!taught.has(after) && !ends.has(after)) {
        return stop(ply, 'opponent', { node, playedSan: replay.sans[ply], taughtSan: null })
      }
    }
  }
}
