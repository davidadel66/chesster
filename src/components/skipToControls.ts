import type { MouseEvent } from 'react'
import { PRACTICE_ACTIONS_ID } from './PracticeFoot'

/**
 * "Skip to controls" (Practice, Masters): past the moves rail, the header and the board's pieces to the foot's first
 * action (else the foot).
 */
export function skipToControls(e: MouseEvent<HTMLAnchorElement>) {
  e.preventDefault() // the hash is the route
  const actions = document.getElementById(PRACTICE_ACTIONS_ID)
  ;(actions?.querySelector<HTMLElement>('button:not(:disabled)') ?? actions)?.focus()
}
