import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { ResultLine } from '../practice/result'

/** The foot's actions, where Practice's "Skip to controls" lands. */
export const PRACTICE_ACTIONS_ID = 'practice-actions'

/**
 * Under the board (practice-fork spec §8), one quiet row that wraps when the left side needs the width. Left: the
 * move field "/" opens on your move (ui-ux 8.2) when open, before the rest: an open note (easier-learning 04), else
 * the wrong-move line, or the idea cue (at a punish's start with the side panels, "Punish it" in its place), else
 * the line's or the session's result (ADR 0015), or a stop's line, else (without side panels) the line so far.
 * Right: Why once a move played by hand has a note, then Hint and Skip while playing; Review, Play on, Analyse (a
 * link to Lichess, ui-ux 8.3) and Next after a line; a stop's actions, its one action last. Next and a stop's one
 * action are the primary text button with ↵: Enter presses them. At a stop with nothing left due here and moves due
 * in another opening, that one action is a link, "Next: {opening} · N due", and the stop's own actions are plain.
 * `after`: a row of its own under both (the bot game's engine licence). On a phone the actions are a bar pinned to the
 * bottom that wraps whole labels onto more rows; the shell reserves the bar's real height (`useBarRows`).
 */
export function PracticeFoot({ left, children, after }: { left: ReactNode; children: ReactNode; after?: ReactNode }) {
  const actions = useBarRows()
  return (
    <div className="practice-foot">
      <div className="practice-foot-left">{left}</div>
      <div ref={actions} className="practice-foot-actions" id={PRACTICE_ACTIONS_ID} tabIndex={-1}>
        {children}
      </div>
      {after !== undefined && <div className="practice-foot-after">{after}</div>}
    </div>
  )
}

/**
 * The height of the actions' rows, on the shell as `--phone-bar-rows` (px), so on a phone, where they are a bar pinned
 * to the bottom, the shell keeps the bar's real height free under the board and the foot (App.css; a stop's actions
 * can take two or three rows). Read by nothing wider, where the actions are in the flow.
 */
function useBarRows() {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = bar.current
    const shell = el?.closest<HTMLElement>('.practice-shell')
    if (!el || !shell) return
    const observer = new ResizeObserver(([entry]) => shell.style.setProperty('--phone-bar-rows', `${Math.ceil(entry.contentRect.height)}px`))
    observer.observe(el)
    return () => {
      observer.disconnect()
      shell.style.removeProperty('--phone-bar-rows')
    }
  }, [])
  return bar
}

/** The key a primary foot action answers to (Next, a stop's one action, Next game): shown, not read (the button is). */
export function EnterKey() {
  return <kbd aria-hidden="true">↵</kbd>
}

/** A result in the foot's left slot (ADR 0015): its text in its tone, a check before a success. */
export function FootResult({ result, testId }: { result: ResultLine; testId: string }) {
  return (
    <p className="practice-outcome" data-testid={testId} data-tone={result.tone}>
      {result.tone === 'success' && (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="8" />
          <path d="M4.5 8.3l2.3 2.3 4.7-5" />
        </svg>
      )}
      {result.text}
    </p>
  )
}
