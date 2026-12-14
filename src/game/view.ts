import type { Side } from '../openings'
import type { GameOutcome } from '../progress/progress'

/**
 * Where a bot game is: `unsupported` (no Web Worker or WebAssembly here), `no-engine` (the engine never loaded),
 * `playing`, `scoring` (over; the engine scores your moves past the book), `scored`, `error` (the engine stopped).
 */
export type GameStatus = 'unsupported' | 'no-engine' | 'playing' | 'scoring' | 'scored' | 'error'

export interface GameMoment {
  status: GameStatus
  /** The result from your side once the game is over (mate, draw or Resign); null while it goes on. */
  outcome: GameOutcome | null
  resigned: boolean
  toMove: Side
  side: Side
  /** No move played since the book: the game starts here. */
  atBookEnd: boolean
}

export type Tone = 'success' | 'neutral' | 'danger'

export interface GameView {
  /** The status for the visually hidden live region: the turn, the scoring, the result, or the engine's trouble. */
  live: string
  /** The result title in the header, once the game is over. */
  result: { text: string; tone: Tone } | null
  /** The foot's one line when there is no engine to play. */
  message: { text: string; tone: Tone } | null
  canResign: boolean
  exit: 'Leave game' | 'Back'
}

const SIDE_NAME: Record<Side, string> = { white: 'White', black: 'Black' }

/**
 * What the bot game says at a moment (ui-ux 11, on Practice's shell): the result shows as a title, an engine
 * that can't play as one line in the foot, and the turn only in the live region (as Practice's status). Pure.
 */
export function gameView({ status, outcome, resigned, toMove, side, atBookEnd }: GameMoment): GameView {
  const result = outcome === null ? null : resultOf(outcome, resigned)
  const exit = status === 'playing' || status === 'scoring' ? 'Leave game' : 'Back'
  const problem = (text: string, live: string): GameView => ({ live, result, message: { text, tone: 'danger' }, canResign: false, exit })
  if (status === 'unsupported') return problem('No engine here: this browser can’t run it', 'No engine here')
  if (status === 'no-engine') return problem('No engine here: it didn’t load', 'No engine here')
  if (status === 'error') return problem('The engine stopped', 'The engine stopped')
  if (status === 'scoring') return { live: 'Scoring your moves…', result, message: null, canResign: false, exit }
  if (result !== null) return { live: result.text, result, message: null, canResign: false, exit }
  const live = toMove !== side ? `${SIDE_NAME[toMove]} thinks…` : atBookEnd ? 'The book ends here' : 'Your move'
  return { live, result: null, message: null, canResign: true, exit }
}

function resultOf(outcome: GameOutcome, resigned: boolean): { text: string; tone: Tone } {
  if (outcome === 'win') return { text: 'You won', tone: 'success' }
  if (outcome === 'draw') return { text: 'A draw', tone: 'neutral' }
  return { text: resigned ? 'You resigned' : 'You lost', tone: 'danger' }
}

/** The line under a scored game: how many of your moves past the book the engine scored. */
export function scoredText(scored: number): string {
  if (scored === 0) return 'No move of yours past the book to score.'
  return `Your first ${scored === 1 ? 'move' : `${scored} moves`} past the book, scored by the engine.`
}
