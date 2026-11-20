/**
 * An idea cue (CONTEXT.md; practice-fork spec §7): two to six words saying what your move is for, optionally
 * starting with the moving piece and a colon ("Knight: hit f7 again"). Stored as plain strings in the `cues`
 * table of an opening's notes file; checked by `cueCheck.ts`.
 */
export const CUE_PIECES = ['Pawn', 'Knight', 'Bishop', 'Rook', 'Queen', 'King'] as const
export type CuePiece = (typeof CUE_PIECES)[number]

export interface Cue {
  /** The leading "Piece:", which the UI bolds; null when the cue has none. */
  piece: string | null
  text: string
}

/** Splits the optional leading "Piece:" from a cue's text. */
export function parseCue(cue: string): Cue {
  const m = /^([A-Za-z]+): (.*)$/.exec(cue)
  return m ? { piece: m[1], text: m[2] } : { piece: null, text: cue }
}
