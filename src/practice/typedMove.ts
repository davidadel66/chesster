import { Chess } from 'chess.js'
import type { Move } from 'chess.js'

/** What a typed move reads as: the legal move it names (standard UCI), or why it names none. */
export type TypedMove = { uci: string } | { error: 'illegal' | 'ambiguous' | 'empty' }

// A move in SAN, its parts: the piece (none for a pawn), the square it leaves (file, rank or both), the square it
// goes to, and a promotion's piece ("=Q", or the letter alone, either case).
const SAN = /^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQnbrq]))?$/
// Castling, with the letter O (either case) or zeros: short, or long with a third.
const CASTLE = /^[Oo0]-[Oo0](-[Oo0])?$/
// UCI: the two squares, and a promotion's piece.
const UCI = /^([a-h][1-8])([a-h][1-8])([nbrq])?$/

const uciOf = (m: Move) => m.from + m.to + (m.promotion ?? '')

/** A promotion's piece when named, else any move (a promotion with none named is then one of four). */
const promotes = (m: Move, piece: string | undefined) => piece === undefined || m.promotion === piece.toLowerCase()

/** The legal moves one reading of the text names: castling, UCI or SAN (none when it is none of them). */
function movesNamed(legal: Move[], text: string): Move[] {
  const castle = CASTLE.exec(text)
  if (castle !== null) return legal.filter((m) => (castle[1] === undefined ? m.isKingsideCastle() : m.isQueensideCastle()))
  const uci = UCI.exec(text)
  if (uci !== null) return legal.filter((m) => m.from === uci[1] && m.to === uci[2] && promotes(m, uci[3]))
  const san = SAN.exec(text)
  if (san === null) return []
  const [, piece = 'P', file, rank, to, promotion] = san
  return legal.filter(
    (m) =>
      m.piece === piece.toLowerCase() &&
      m.to === to &&
      (file === undefined || m.from[0] === file) &&
      (rank === undefined || m.from[1] === rank) &&
      promotes(m, promotion),
  )
}

/**
 * The text's readings, in order: as typed, then with a lower-case piece letter read as the piece ("nf3" is Nf3).
 * "b" is a file before it is a bishop: "bxc3" is the pawn's capture when the pawn can make it.
 */
function readings(text: string): string[] {
  return /^[nbrqk]/.test(text) ? [text, text[0].toUpperCase() + text.slice(1)] : [text]
}

/**
 * The legal move `text` names in the position `fen` (ui-ux 8.2: type a move after "/"): SAN with or without its
 * check and comment marks ("Qh5+", "e4!?"), a piece letter in either case where that names one move ("nf3"),
 * castling as O-O or 0-0, or UCI ("e2e4", "e7e8q"). A promotion names its piece ("e8=Q", "e8Q"). More than one legal
 * move named (two knights for "Nd2", a promotion with no piece) is ambiguous; nothing typed is empty.
 */
export function parseTypedMove(fen: string, text: string): TypedMove {
  const typed = text.trim().replace(/[+#!?]+$/, '')
  if (typed === '') return { error: 'empty' }
  const legal = new Chess(fen).moves({ verbose: true })
  for (const reading of readings(typed)) {
    const found = movesNamed(legal, reading)
    if (found.length === 1) return { uci: uciOf(found[0]) }
    if (found.length > 1) return { error: 'ambiguous' }
  }
  return { error: 'illegal' }
}
