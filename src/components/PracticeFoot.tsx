import type { ReactNode } from 'react'

/**
 * Under the board (practice-fork spec §8), one quiet row. Left: an open note (easier-learning 04), else the
 * wrong-move line, or the idea cue, or a stop's line (without side panels, else the line so far). Right: Why once
 * a move played by hand has a note, then Hint and Skip while playing; Review, Play on and Next after a line; the
 * one action of a stop.
 */
export function PracticeFoot({ left, children }: { left: ReactNode; children: ReactNode }) {
  return (
    <div className="practice-foot">
      <div className="practice-foot-left">{left}</div>
      <div className="practice-foot-actions">{children}</div>
    </div>
  )
}
