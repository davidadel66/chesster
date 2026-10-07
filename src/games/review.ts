import type { GameSummary } from '../progress/progress'

/** What the review popup is about: the position where the book ended, in one game or across a hotspot's games. */
export interface ReviewFocus {
  nodeId: string | null // the tree node at that position
  bandId: GameSummary['bandId']
  atPly: number // the ply of the move that ended the book (or the last book ply when nobody left)
  taughtSan: string | null // your move the tree teaches there (when you left)
  playedSans: string[] // what was played there instead (yours when you left; the opponent's when they did)
  leftFirst: GameSummary['leftFirst']
}

/** A single game's focus: where its book ended. */
export function focusOfGame(game: GameSummary): ReviewFocus {
  return {
    nodeId: game.nodeId,
    bandId: game.bandId,
    atPly: game.atPly ?? Math.max(0, game.inBookPlies - 1),
    taughtSan: game.taughtSan,
    playedSans: game.playedSan === null ? [] : [game.playedSan],
    leftFirst: game.leftFirst,
  }
}
