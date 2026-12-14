import type { Side, TreeParams } from '../openings'

export interface Opening {
  eco: string
  name: string
}
export interface ExplorerMove {
  uci: string
  san: string
  white: number
  draws: number
  black: number
  opening?: Opening | null
}
export interface ExplorerPosition {
  white: number
  draws: number
  black: number
  moves: ExplorerMove[]
  opening: Opening | null
}
export interface ExplorerClient {
  /** `play` = standard-UCI path from the initial position. */
  position(play: string[], ratings: number[]): Promise<ExplorerPosition>
}

export interface OpponentMove {
  san: string
  uci: string
  share: number
  games: number
}
export interface LearnerMove {
  san: string
  uci: string
  games: number
  share?: number // your first move at the root only: its share of the trunk position's games
}
/**
 * An opponent move the tree keeps because the engine punishes it (gamification spec "Deviation drills"): common
 * enough (share and games), not a reply, and at least `minMistakeGain` worse for the opponent after your best
 * answer, which is `punish`. `gain` is in centipawns from your side (a forced mate counts as 1000).
 */
export interface Mistake {
  san: string
  uci: string
  share: number
  games: number
  punish: { san: string; uci: string }
  gain: number
}
export interface TreeNode {
  id: string // 'root', or the standard-UCI path after the band line joined by '.', e.g. 'g8f6.d2d3.f8c5.c2c3'
  parentId: string | null // null only for root
  depth: number // root 0, its children 1, ...
  ply: number // half-moves from the initial position to `fen`
  fen: string // after learnerMove if present, else after opponentMove
  opponentMove: OpponentMove | null // null only for root
  learnerMove: LearnerMove | null // root: your first move if you move after the trunk; else null if < minGames games or no moves
  pathShare: number // root 1; child = parent.pathShare * opponentMove.share
  games: number // root: total games in the root position (after your first move, if any); others: opponentMove.games
  opening: Opening | null // most specific name known
  children: string[] // child ids, ordered by opponentMove.games descending
  mistakes?: Mistake[] // the opponent's common mistakes from `fen` (where it's their move), most played first; absent or [] where the tree doesn't branch (read it via `mistakesOf`)
}
/** A node's mistakes, [] when the tree carries none there (older data, or a position that doesn't branch). */
export const mistakesOf = (node: Pick<TreeNode, 'mistakes'>): Mistake[] => node.mistakes ?? []

/** An opening's one tree: its node graph (read it with `oneTree`). */
export interface BandTree {
  bandId: string // 'all', the one pooled tree (ADR 0008)
  label: string
  ratings: number[]
  rootId: 'root'
  nodes: Record<string, TreeNode>
}
export interface OpeningTree {
  openingId: string
  name: string
  learner: Side
  trunk: string[]
  trunkSan: string[] // ['e4','e5','Nf3','Nc6','Bc4']
  speeds: string[]
  params: TreeParams
  generatedAt: string // ISO timestamp (changes on every build-tree run)
  bands: BandTree[] // one entry, 'all'; read it with `oneTree`
}

/** The id of the tree file's one entry (spec "The tree format"). */
export const ONE_TREE = 'all'

/** The opening's one tree: the file's `all` entry. Nothing else reads `bands`. */
export function oneTree(tree: Pick<OpeningTree, 'openingId' | 'bands'>): BandTree {
  const found = tree.bands.find((b) => b.bandId === ONE_TREE)
  if (!found) throw new Error(`No tree in ${tree.openingId}'s file`)
  return found
}

export type GameResult = '1-0' | '0-1' | '1/2-1/2'
/** White's point of view; mate ≠ 0; `result` = game over (checkmate, stalemate or draw). */
export type Evaluation = { cp: number } | { mate: number } | { result: GameResult }
export interface EvalTable {
  engine: string
  depth: number
  evals: Record<string, Evaluation> // key = positionKey
  costs?: CostTable // absent until `build-costs` has run for the opening
}
/**
 * What a tried move loses against the taught move, from your side (`costOf` in `src/practice/consequence.ts`):
 * centipawns, capped at ±1000 (negative: the engine prefers the tried move), or a forced mate the tried move
 * allows or the taught move had and the tried one misses.
 */
export type MoveCost = number | 'allows-mate' | 'misses-mate'
/**
 * The cost of every legal move but the taught one at each position where Practice asks for your move or a punish
 * (`npm run build-costs`, easier-learning spec "The cost data"). A move is searched at `screenDepth` first; one
 * whose cost there is under `fullDepthBelow` is searched again at the file's `depth`, against the taught move's
 * eval at that depth, so every cost under a pawn (also good, playable, some of your edge) is a full-depth one.
 */
export interface CostTable {
  screenDepth: number
  fullDepthBelow: number // centipawns
  positions: Record<string, Record<string, MoveCost>> // key = positionKey of the asked position, then the tried move's standard UCI
}
/**
 * A master game in an opening (ui-ux 25, ADR 0019): picked from the Lichess masters database by `build-masters`,
 * committed as `src/data/<id>.masters.json`. The event as the source gives it; names too ("Carlsen, M."), except
 * that a surname-first player is written whole ("Ding Liren") by the build's name table (decisions #17); the moves
 * in SAN from the initial position.
 */
export interface MasterGame {
  id: string // the masters database's game id
  white: string
  black: string
  whiteElo?: number
  blackElo?: number
  year: number
  event?: string
  result: GameResult
  sans: string[]
}
/** An opening's master games (1–3); an opening without any has no file. */
export interface MastersFile {
  games: MasterGame[]
}
export interface NoteTable {
  notes: Record<string, string> // key = moveKey
  /** Idea cues for your moves (practice-fork spec §7): "Knight: hit f7 again". Absent until an opening's are written. */
  cues?: Record<string, string> // key = moveKey
}
export interface ShowableMove {
  key: string // moveKey(fenBefore, uci)
  fenBefore: string
  fenAfter: string
  uci: string
  san: string
  mover: Side
  role: 'learner' | 'opponent' // 'learner' when `mover` is the tree's side (your move)
  plyBefore: number
  lineSan: string[] // SANs from move 1 through this move
}

/** A position's eval and the engine's best move there (standard UCI; null when the game is over). */
export interface Analysis {
  ev: Evaluation
  best: string | null
}

/** Evaluates positions for the builder's choice of your move (ADR 0009); results in the same order, White's point of view. */
export interface PositionEvaluator {
  /** With best moves, for the builder's mistakes; without it, trees carry no mistakes. */
  analyseMany?(fens: string[]): Promise<Analysis[]>
  evaluateMany(fens: string[]): Promise<Evaluation[]>
}
