import type { Evaluation } from '../tree/types'

/**
 * The few UCI lines the bot games read (gamification spec "Bot games"), pure: the last score of a search in
 * White's view (UCI scores are from the side to move), and the best move. Mirrors scripts/stockfish.ts, which
 * `src/` must never import.
 */
export function parseBestMove(line: string): string | null {
  const m = /^bestmove (\S+)/.exec(line)
  return m === null || m[1] === '(none)' ? null : m[1]
}

/** The last non-bound `info … score` line → White's view; null when the search printed none. */
export function parseScore(lines: string[], fen: string): Evaluation | null {
  const scoreLine = lines.findLast(
    (l) => l.startsWith('info') && l.includes(' score ') && !l.includes('lowerbound') && !l.includes('upperbound'),
  )
  const m = scoreLine?.match(/ score (cp|mate) (-?\d+)/)
  if (!m) return null
  const sign = fen.split(' ')[1] === 'b' ? -1 : 1
  const value = sign * Number(m[2]) || 0
  return m[1] === 'cp' ? { cp: value } : { mate: value }
}
