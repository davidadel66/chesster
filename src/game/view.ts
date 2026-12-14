import { SIDE_LABEL } from '../openings'
import type { Side } from '../openings'
import type { ResultLine } from '../practice/result'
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

export interface GameView {
  /** The status for the visually hidden live region: the turn, the scoring, the result, or the engine's trouble. */
  live: string
  /** The result title in the header, once the game is over (ADR 0015's tones). */
  result: ResultLine | null
  /** The foot's one line when there is no engine to play (said in the danger tone). */
  message: string | null
  canResign: boolean
  /** The bot is thinking: its turn in a game in play. */
  thinking: boolean
  /** The game is over: its last position can be analysed on Lichess. */
  canAnalyse: boolean
  exit: 'Leave game' | 'Back'
  /** The foot's primary action: Back once the game is over, Play this on Lichess with no engine; none in play. */
  primary: 'exit' | 'lichess' | null
}

/**
 * What the bot game says at a moment (ui-ux 11, on Practice's shell): the result shows as a title, an engine
 * that can't play as one line in the foot, and the turn only in the live region (as Practice's status). Pure.
 */
export function gameView({ status, outcome, resigned, toMove, side, atBookEnd }: GameMoment): GameView {
  const result = outcome === null ? null : resultOf(outcome, resigned)
  const exit = status === 'playing' || status === 'scoring' ? 'Leave game' : 'Back'
  const base = { result, canResign: false, thinking: false, canAnalyse: result !== null, exit, primary: exit === 'Back' ? 'exit' : null } as const
  const problem = (message: string, live: string): GameView => ({ ...base, live, message, primary: 'lichess' })
  if (status === 'unsupported') return problem('No engine here: this browser can’t run it', 'No engine here')
  if (status === 'no-engine') return problem('No engine here: it didn’t load', 'No engine here')
  if (status === 'error') return problem('The engine stopped', 'The engine stopped')
  if (status === 'scoring') return { ...base, live: 'Scoring your moves…', message: null }
  if (result !== null) return { ...base, live: result.text, message: null }
  const thinking = toMove !== side
  const live = thinking ? `${SIDE_LABEL[toMove]} thinks…` : atBookEnd ? 'The book ends here' : 'Your move'
  return { ...base, live, message: null, canResign: true, thinking }
}

function resultOf(outcome: GameOutcome, resigned: boolean): ResultLine {
  if (outcome === 'win') return { text: 'You won', tone: 'success' }
  if (outcome === 'draw') return { text: 'A draw', tone: 'neutral' }
  return { text: resigned ? 'You resigned' : 'You lost', tone: 'danger' }
}

/** The line under a scored game: how many of your moves past the book the engine scored. */
export function scoredText(scored: number): string {
  if (scored === 0) return 'No move of yours past the book to score.'
  return `Your first ${scored === 1 ? 'move' : `${scored} moves`} past the book, scored by the engine.`
}
