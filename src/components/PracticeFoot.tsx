import type { ReactNode } from 'react'

/**
 * Under the board (practice-fork spec §8), one quiet row that wraps when the left side needs the width. Left: an
 * open note (easier-learning 04), else the wrong-move line, or the idea cue (at a punish's start with the side
 * panels, "Punish it" in its place), else the line's or the session's result (ADR 0015), or a stop's line, else
 * (without side panels) the line so far. Right: Why once a move played by hand has a note, then Hint and Skip
 * while playing; Review, Play on and Next after a line; a stop's actions, its one action last. Next and a stop's one
 * action are the primary text button with ↵: Enter presses them. At a stop with nothing left due here and moves due
 * in another opening, that one action is a link, "Next: {opening} · N due", and the stop's own actions are plain.
 */
export function PracticeFoot({ left, children }: { left: ReactNode; children: ReactNode }) {
  return (
    <div className="practice-foot">
      <div className="practice-foot-left">{left}</div>
      <div className="practice-foot-actions">{children}</div>
    </div>
  )
}
