/**
 * A line's result as the foot shows it (ADR 0015): its text and its tone. Pure.
 */
export type ResultTone = 'success' | 'neutral' | 'danger'

export interface ResultLine {
  text: string
  tone: ResultTone
}

/** One rule for a line's moves and a session's lines: all clean → success; some → neutral; none → danger. */
export function resultTone(clean: number, total: number): ResultTone {
  return clean === total ? 'success' : clean === 0 ? 'danger' : 'neutral'
}

/**
 * The result of a line: `clean` of the `total` moves you played by hand. A line with none played by hand (every move
 * played itself, as after Review anyway on settled lines) has nothing to count: "Line complete".
 */
export function lineResult(clean: number, total: number): ResultLine {
  if (total === 0) return { text: 'Line complete', tone: 'neutral' }
  return { text: `${clean} of ${total} clean`, tone: resultTone(clean, total) }
}

/**
 * The plan's end ("Session done"): its lines counted by the same rule (`planScore`: each line's latest play), then
 * the stop's own line when there is one ("All caught up in Two Knights Defense"). No line counted: neutral.
 */
export function sessionResult(score: { clean: number; lines: number }, stopLine: string | null): ResultLine {
  const count = score.lines === 0 ? null : `${score.clean} of ${score.lines} clean`
  const text = ['Session done', count, stopLine].filter((part) => part !== null).join(' · ')
  return { text, tone: score.lines === 0 ? 'neutral' : resultTone(score.clean, score.lines) }
}
