import { Chess } from 'chess.js'
import type { Color, PieceSymbol, Square } from 'chess.js'
import { showableMoves } from '../tree/annotations'
import { formatLine, moveLabel, playUci } from '../tree/format'
import type { NoteTable, OpeningTree, ShowableMove } from '../tree/types'
import { CUE_PIECES, parseCue } from './cue'

/**
 * The idea-cue checker (practice-fork spec §7 "Check"): one pure module for the data test and `cues-todo`.
 * It verifies a closed vocabulary against the position with chess.js (the piece, squares, attack words, check
 * and capture words) and lists every other word as unchecked, for a human to skim. Never imported by the app.
 */

export const CUE_MIN_WORDS = 2
export const CUE_MAX_WORDS = 6
export const CUE_MAX_CHARS = 40

/** Rule 6: after one of these, each opponent piece named must be attacked. */
const ATTACK_WORDS = ['hit', 'attack', 'kick', 'chase', 'threaten', 'target', 'pressure', 'fork']
/** Rule 7: these need the move to be a capture. */
const CAPTURE_WORDS = ['take', 'capture', 'recapture', 'win']
/** Words that claim nothing, so they are neither checked nor listed as unchecked. */
const FILLER = new Set(
  'a an the and or to at on of in for with by from it its your their them him his again too now then first up out back'.split(' '),
)

const PIECE_NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const PIECE_SYMBOL = Object.fromEntries(Object.entries(PIECE_NAME).map(([s, n]) => [n, s])) as Record<string, PieceSymbol>

/** The one of `bases` that `word` is a form of ("hits", "hitting", "taking", "attacked"), else null. */
function baseOf(word: string, bases: readonly string[]): string | null {
  const stems = [word]
  for (const ending of ['s', 'es', 'ing', 'ed', 'd']) {
    if (!word.endsWith(ending)) continue
    const stem = word.slice(0, -ending.length)
    stems.push(stem, `${stem}e`) // taking → take
    if (stem.at(-1) === stem.at(-2)) stems.push(stem.slice(0, -1)) // hitting → hit
  }
  return stems.find((stem) => bases.includes(stem)) ?? null
}

const isSquare = (token: string): boolean => /^[a-h][1-8]$/.test(token)
const stripCheck = (s: string): string => s.replace(/[+#]/g, '')
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** SAN as a whole token in any case, check marks ignored on both sides (as the notes test does). */
function mentionsSan(text: string, san: string): boolean {
  return new RegExp(`(^|[^A-Za-z0-9])${escapeRe(stripCheck(san))}([^A-Za-z0-9]|$)`, 'i').test(stripCheck(text))
}

export interface CueMove {
  fenBefore: string
  uci: string
}

export interface CueCheck {
  /** Rules 2–7 broken; empty when the cue passes. */
  violations: string[]
  /** The words outside the checked vocabulary: claims a human must skim. */
  unchecked: string[]
}

/** Checks `cue` for the move `move` (spec rules 2–7; rule 1 is `checkCues`'). */
export function checkCue(cue: string, move: CueMove): CueCheck {
  const violations: string[] = []
  const unchecked: string[] = []

  const before = new Chess(move.fenBefore)
  const you: Color = before.turn()
  const them: Color = you === 'w' ? 'b' : 'w'
  const after = new Chess(move.fenBefore)
  const played = playUci(after, move.uci)
  const castling = played.isKingsideCastle() || played.isQueensideCastle()
  const capture = played.isCapture() || played.isEnPassant()
  // The squares the moved men stand on afterwards: the piece's, and the rook's when castling.
  const movedTo: string[] = [played.to]
  if (castling) movedTo.push((played.isKingsideCastle() ? 'f' : 'd') + played.to[1])

  /** Attacked, after the move, by the moved piece or by a piece of yours that did not attack it before. */
  const attackedBy = (square: string, movedOnly = false): boolean => {
    const now = after.attackers(square as Square, you) as string[]
    if (now.some((from) => movedTo.includes(from))) return true
    if (movedOnly) return false
    const was = before.attackers(square as Square, you) as string[]
    return now.some((from) => !was.includes(from))
  }
  /** The squares of the opponent's pieces of one type, after the move. */
  const theirs = (type: PieceSymbol): string[] =>
    after
      .board()
      .flat()
      .filter((p) => p !== null && p.color === them && p.type === type)
      .map((p) => (p as { square: string }).square)

  // Rule 2: the shape.
  const words = cue.split(/\s+/).filter(Boolean)
  if (cue !== words.join(' ')) violations.push('spacing: single spaces, no leading or trailing space')
  if (words.length < CUE_MIN_WORDS || words.length > CUE_MAX_WORDS) {
    violations.push(`${words.length} ${words.length === 1 ? 'word' : 'words'}, not ${CUE_MIN_WORDS}–${CUE_MAX_WORDS} words`)
  }
  if (cue.length > CUE_MAX_CHARS) violations.push(`${cue.length} characters, more than ${CUE_MAX_CHARS} characters`)
  if (/\.$/.test(cue)) violations.push('ends with a full stop')

  // Rule 3: a leading piece is the piece that moves (the king for castling).
  const { piece, text } = parseCue(cue)
  if (piece !== null) {
    if (!(CUE_PIECES as readonly string[]).includes(piece)) violations.push(`"${piece}:" is not a piece (${CUE_PIECES.join(', ')})`)
    else if (piece.toLowerCase() !== PIECE_NAME[played.piece]) violations.push(`"${piece}:" but the move moves a ${PIECE_NAME[played.piece]}`)
  }
  if (text.includes(':')) violations.push('a colon outside the leading "Piece:"')

  // Rule 4: never the move or its square.
  if (mentionsSan(cue, played.san)) violations.push(`names the move ${stripCheck(played.san)}`)
  else if (new RegExp(`(^|[^a-z0-9])${played.to}([^a-z0-9]|$)`, 'i').test(cue)) violations.push(`names the destination square ${played.to}`)
  if (castling && /(^|[^a-z])castl/i.test(cue)) violations.push('a castling cue may not say "castl…"')

  // Rules 5–7, clause by clause: an attack word governs the pieces named after it up to the next comma.
  for (const clause of text.split(',')) {
    const tokens = clause
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''))
      // "the a7-pawn": a square inside a compound is still a square named.
      .flatMap((t) => (t.split(/[^a-z0-9]+/).some(isSquare) ? t.split(/[^a-z0-9]+/) : [t]))
      .filter(Boolean)
    let attack: string | null = null // the attack word in force
    let attackWord = '' // as written
    let targets = 0 // the squares and pieces it was given
    const forked: string[] = []
    const closeAttack = () => {
      if (attack === null) return
      if (targets === 0) unchecked.push(attackWord) // "attack the centre": nothing to verify
      if (attack === 'fork' && forked.length < 2 && targets > 0) violations.push(`fork needs two pieces attacked by the moved piece, found ${forked.length}`)
    }
    for (const token of tokens) {
      if (FILLER.has(token)) continue
      if (isSquare(token)) {
        // Rule 5.
        if (!attackedBy(token)) violations.push(`${token} is not attacked by the moved piece or a newly attacking piece`)
        if (attack !== null) targets++
        continue
      }
      const attackBase = baseOf(token, ATTACK_WORDS)
      if (attackBase !== null) {
        closeAttack()
        attack = attackBase
        attackWord = token
        targets = 0
        forked.length = 0
        continue
      }
      const pieceBase = baseOf(token, Object.values(PIECE_NAME))
      if (pieceBase !== null && attack !== null) {
        // Rule 6: an opponent piece of that type is attacked (by the moved piece itself for a fork).
        targets++
        const hit = theirs(PIECE_SYMBOL[pieceBase]).filter((sq) => attackedBy(sq, attack === 'fork'))
        if (hit.length === 0) violations.push(`${attackWord} the ${pieceBase}: no ${pieceBase} is attacked`)
        else forked.push(...(token === pieceBase ? [hit.find((sq) => !forked.includes(sq)) ?? hit[0]] : hit).filter((sq) => !forked.includes(sq)))
        continue
      }
      // Rule 7.
      if (baseOf(token, ['check']) !== null) {
        if (!after.isCheck()) violations.push(`"${token}" but the move does not give check`)
        continue
      }
      if (baseOf(token, CAPTURE_WORDS) !== null) {
        if (!capture) violations.push(`"${token}" but the move is not a capture`)
        continue
      }
      unchecked.push(token)
    }
    closeAttack()
  }

  return { violations, unchecked }
}

/** One of your moves with its cue (if any) and the check's result. */
export interface CueRow extends CueCheck {
  move: ShowableMove
  note: string | undefined
  cue: string | undefined
}

export interface CueReport {
  /** Every move of yours in the tree, in `showableMoves` order. */
  rows: CueRow[]
  /** Keys in the `cues` table that are not one of your moves (rule 1). */
  orphans: string[]
}

/** Your moves in `tree`: the ones a cue is written for. */
export function yourMoves(tree: OpeningTree): ShowableMove[] {
  return showableMoves(tree).filter((m) => m.role === 'learner')
}

/** Checks an opening's whole `cues` table against its tree and notes (a file without the table: every cue missing). */
export function checkCues(tree: OpeningTree, table: NoteTable): CueReport {
  const cues: Record<string, unknown> = table.cues ?? {}
  const moves = yourMoves(tree)
  const keys = new Set(moves.map((m) => m.key))
  const rows = moves.map((move): CueRow => {
    const note = Object.hasOwn(table.notes, move.key) ? table.notes[move.key] : undefined
    if (!Object.hasOwn(cues, move.key)) return { move, note, cue: undefined, violations: [], unchecked: [] }
    const cue = cues[move.key]
    if (typeof cue !== 'string') return { move, note, cue: JSON.stringify(cue), violations: ['the cue is not a string'], unchecked: [] }
    const check = checkCue(cue, move)
    // Rule 1: a cue is written from the move's note.
    return { move, note, cue, violations: [...(note === undefined ? ['the move has no note'] : []), ...check.violations], unchecked: check.unchecked }
  })
  return { rows, orphans: Object.keys(cues).filter((k) => !keys.has(k)) }
}

/** "4.Ng5 in 1.e4 e5 … 4.Ng5 [key=…]": how a move is named in the problems below. */
export function cueMoveLabel(m: ShowableMove): string {
  return `${moveLabel(m.plyBefore, m.san)} in ${formatLine(m.lineSan)} [key=${m.key}]`
}

/** Everything wrong with a table, one line each: missing cues, violations, orphans. Empty when it is complete and valid. */
export function cueProblems(report: CueReport): string[] {
  const problems: string[] = []
  for (const row of report.rows) {
    if (row.cue === undefined) problems.push(`MISSING ${cueMoveLabel(row.move)}`)
    else if (row.violations.length > 0) problems.push(`${cueMoveLabel(row.move)}: ${row.violations.join('; ')} — "${row.cue}"`)
  }
  for (const key of report.orphans) problems.push(`ORPHAN [key=${key}]`)
  return problems
}
