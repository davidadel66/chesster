/**
 * Whether a note gives away the move you are asked for (review of easier-learning, F1): at your move on a Learning
 * or Known move (or punish), a note that names it is not offered until it is played, so Why and This line can't
 * hand you the move you are to recall. Pure.
 */

/** The move you are asked for, as a note could name it: its SAN and the square it lands on. */
export interface AskedMove {
  san: string
  to: string // the destination square of its standard UCI ('g1' for White's O-O)
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** `text` as a word of its own: no letter or digit right before or after it. */
const asWord = (text: string) => new RegExp(`(?<![A-Za-z0-9])${escape(text)}(?![A-Za-z0-9])`)
/** O-O, O-O-O, 0-0 or a word starting "castl", in any case. */
const CASTLING = /(?:O-O|0-0)|(?<![A-Za-z])castl/i

/**
 * True when `note` names `move`: by its SAN without a check or mate sign ("Nxf7", "d4", "dxe5"), for a piece move by
 * the same piece to the same square in any SAN form ("…Ne5" for Nxe5, "Nd2" for Nbd2), by its destination square as
 * a word ("the d5 pawn"), or, for castling, by O-O, 0-0 or a word starting "castl" (any case). A square inside
 * another move ("Bc4") is that move's, not a word of its own.
 */
export function givesAway(note: string, move: AskedMove): boolean {
  const san = move.san.replace(/[+#]+$/, '')
  if (asWord(san).test(note) || asWord(move.to).test(note)) return true
  if (/^[KQRBN]/.test(san) && new RegExp(`(?<![A-Za-z0-9])${san[0]}[a-h]?[1-8]?x?${move.to}(?![A-Za-z0-9])`).test(note)) return true
  return san.startsWith('O-O') && CASTLING.test(note)
}
