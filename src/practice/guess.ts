import { Chess } from 'chess.js'
import { moverAt } from '../analysis/stages'
import type { Side } from '../openings'
import { moveKey, yourMoveKeys } from '../tree/annotations'
import { bandLine, isLegalUci, uciOf } from '../tree/format'
import { oneTree } from '../tree/types'
import type { MasterGame, OpeningTree } from '../tree/types'
import { resultTone } from './result'
import type { ResultLine } from './result'

/**
 * Guess the move (ui-ux 25, ADR 0019): a master game replayed on Practice's shell, where you guess your side's
 * moves and the opponent's play themselves. Pure; it records nothing.
 */

/** A game runs to this move (your side's and the opponent's), or to its end if sooner. */
export const GUESS_MOVES = 30

/**
 * What became of one of your moves: guessed first time; the move Lines teaches there, also good (decisions #17), then
 * the master's move; missed (a wrong guess, then the master's move); or skipped.
 */
export type GuessMark = 'guessed' | 'also-good' | 'missed' | 'skipped'

export interface GuessState {
  side: Side
  /** The game's moves in standard UCI, and the position before each (`fens[i]` is before ply i; one more at the end). */
  ucis: string[]
  sans: string[]
  fens: string[]
  /** Plies on the board. */
  ply: number
  /** The ply the game ends at: move GUESS_MOVES, or the game's last. */
  end: number
  /** Your moves decided so far, by ply. */
  marks: Record<number, GuessMark>
  /** A guess other than the master's at your move (wrong, or also good), while the master's move is shown before it plays. */
  reveal: { tried: string; master: string } | null
  /** Your moves the opening's tree teaches (`moveKey`s): at a position in the tree, its move is also good. */
  taught: ReadonlySet<string>
}

/** Whose turn it is: yours to guess, the opponent's (it plays itself), or the game is over. */
export type GuessTurn = 'you' | 'opponent' | 'done'

const NOTHING_TAUGHT: ReadonlySet<string> = new Set()

/** The `moveKey`s of your moves in the opening's tree: what Lines teaches at each of its positions. */
export function taughtKeys(tree: OpeningTree): ReadonlySet<string> {
  return new Set(yourMoveKeys(tree, oneTree(tree)))
}

/**
 * A game to guess in, on the board from `from` (the trunk's end: the moves before it are known); `taught`, the
 * moves Lines teaches (`taughtKeys`), are also good where the game is still in the tree.
 */
export function startGuess(game: Pick<MasterGame, 'sans'>, side: Side, from = 0, taught = NOTHING_TAUGHT): GuessState {
  const chess = new Chess()
  const fens = [chess.fen()]
  const ucis: string[] = []
  const sans: string[] = []
  for (const san of game.sans) {
    const move = chess.move(san)
    ucis.push(uciOf(move))
    sans.push(move.san)
    fens.push(chess.fen())
  }
  const end = Math.min(ucis.length, 2 * GUESS_MOVES)
  return { side, ucis, sans, fens, ply: Math.min(from, end), end, marks: {}, reveal: null, taught }
}

export function guessTurn(state: GuessState): GuessTurn {
  if (state.ply >= state.end) return 'done'
  return moverAt(state.ply) === state.side ? 'you' : 'opponent'
}

/** The opponent's move, played (nothing changes when it is not the opponent's turn). */
export function playOpponent(state: GuessState): GuessState {
  if (guessTurn(state) !== 'opponent') return state
  return { ...state, ply: state.ply + 1 }
}

/**
 * What a guess did: the master's move (played); the move Lines teaches there (also good: the master's is shown, then
 * played); another legal move (wrong: the same); or nothing.
 */
export type GuessOutcome = 'correct' | 'also-good' | 'wrong' | 'illegal'

/** Your guess `uci` (standard UCI) at your move. */
export function guessMove(state: GuessState, uci: string): { state: GuessState; outcome: GuessOutcome } {
  if (guessTurn(state) !== 'you' || state.reveal !== null) return { state, outcome: 'illegal' }
  const master = state.ucis[state.ply]
  if (uci === master) {
    return { state: { ...state, ply: state.ply + 1, marks: { ...state.marks, [state.ply]: 'guessed' } }, outcome: 'correct' }
  }
  if (!isLegalUci(state.fens[state.ply], uci)) return { state, outcome: 'illegal' }
  const alsoGood = state.taught.has(moveKey(state.fens[state.ply], uci))
  return {
    state: { ...state, marks: { ...state.marks, [state.ply]: alsoGood ? 'also-good' : 'missed' }, reveal: { tried: uci, master } },
    outcome: alsoGood ? 'also-good' : 'wrong',
  }
}

/**
 * Skip: the master's move at your move, played. A move you missed stays missed (the panel plays the revealed move
 * this way once it has been shown); one not guessed at is skipped.
 */
export function skipGuess(state: GuessState): GuessState {
  if (guessTurn(state) !== 'you') return state
  return { ...state, ply: state.ply + 1, marks: { ...state.marks, [state.ply]: state.marks[state.ply] ?? 'skipped' }, reveal: null }
}

/** Whether a mark counts as a good guess: the master's move first time, or the move Lines teaches. */
export const goodGuess = (mark: GuessMark | undefined): boolean => mark === 'guessed' || mark === 'also-good'

/** Your moves guessed well first time, of your moves decided so far (at the end: every one of your moves in the game). */
export function guessCount(state: GuessState): { guessed: number; total: number } {
  const marks = Object.values(state.marks)
  return { guessed: marks.filter(goodGuess).length, total: marks.length }
}

/** The end in the foot (ADR 0015's tones): "12 of 27 guessed". */
export function guessResult({ guessed, total }: { guessed: number; total: number }): ResultLine {
  return { text: `${guessed} of ${total} guessed`, tone: resultTone(guessed, total) }
}

/** The players by surname, White first: "Carlsen – Nakamura" (the source gives "Carlsen, M."). */
export function gameTitle(game: Pick<MasterGame, 'white' | 'black'>): string {
  const surname = (name: string) => name.split(',')[0].trim()
  return `${surname(game.white)} – ${surname(game.black)}`
}

/**
 * The deepest node of the opening's tree the game's moves (standard UCI) reach, a node counting once the game
 * plays its opponent move and its move of yours (if it has one): 'root' when the game leaves the tree straight
 * after the moves before the branches, null when it never plays them.
 */
export function lastTreeNode(tree: OpeningTree, ucis: string[]): string | null {
  const band = oneTree(tree)
  const start = bandLine(tree, band)
  if (!start.every((u, i) => ucis[i] === u)) return null
  let id: string = band.rootId
  let at = start.length
  for (;;) {
    const next = band.nodes[id].children.find((c) => {
      const node = band.nodes[c]
      return node.opponentMove?.uci === ucis[at] && (node.learnerMove === null || node.learnerMove.uci === ucis[at + 1])
    })
    if (next === undefined) return id
    at += band.nodes[next].learnerMove === null ? 1 : 2
    id = next
  }
}

/** A game's result as the list writes it: "1–0", "0–1", "½–½". */
export function gameResult(result: MasterGame['result']): string {
  return result === '1/2-1/2' ? '½–½' : result.replace('-', '–')
}
