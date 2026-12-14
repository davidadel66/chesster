import type { ReactNode } from 'react'

/** The foot's actions, where Practice's "Skip to controls" lands. */
export const PRACTICE_ACTIONS_ID = 'practice-actions'

/**
 * Under the board (practice-fork spec §8), one quiet row that wraps when the left side needs the width. Left: an
 * open note (easier-learning 04), else the wrong-move line, or the idea cue (at a punish's start with the side
 * panels, "Punish it" in its place), else the line's or the session's result (ADR 0015), or a stop's line, else
 * (without side panels) the line so far. Right: Why once a move played by hand has a note, then Hint and Skip
 * while playing; Review, Play on and Next after a line; the one action of a stop. Next and a stop's one action are
 * the primary text button with ↵: Enter presses them. `after`: a row of its own under both (the bot game's
 * engine licence).
 */
export function PracticeFoot({ left, children, after }: { left: ReactNode; children: ReactNode; after?: ReactNode }) {
  return (
    <div className="practice-foot">
      <div className="practice-foot-left">{left}</div>
      <div className="practice-foot-actions" id={PRACTICE_ACTIONS_ID} tabIndex={-1}>
        {children}
      </div>
      {after !== undefined && <div className="practice-foot-after">{after}</div>}
    </div>
  )
}
