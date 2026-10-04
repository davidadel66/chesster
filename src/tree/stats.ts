import type { BandTree, EvalTable, Evaluation, ExplorerPosition } from './types'

// O1 placeholder: the §4.5 types, so `tsc -b` (which includes stats.test.ts) stays green until O4
// implements computeOpeningStats test-first.

export interface OpeningBandStats {
  reach: number // root total games / start-position total games (0..1)
  games: number // total(rootPos)
  white: number // root W/D/L as fractions summing to 1
  draws: number
  black: number
  evalAtRoot: Evaluation // from evals[positionKey(root.fen)]
  lines: number // leaf count of the band tree
  maxDepth: number // max node depth
  nodes: number
  opponentMoves: number // count of non-root nodes (each = one opponent move)
  punishable: number // non-root nodes whose opponent move swings the eval ≥ +100cp for White
  punishRate: number // punishable / opponentMoves (0 when opponentMoves is 0)
  topReplies: { san: string; share: number }[] // root.children's opponent moves, in order (max 5)
}

export function computeOpeningStats(input: {
  tree: BandTree
  evals: EvalTable
  startPos: ExplorerPosition
  rootPos: ExplorerPosition
}): OpeningBandStats {
  void input
  throw new Error('computeOpeningStats: not implemented until O4')
}
