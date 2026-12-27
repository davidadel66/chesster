/**
 * The study pages' keyboard shortcuts (ui-ux 4.4): the one filter every window key handler goes through, and the
 * keys each screen lists on its "?" sheet. The DOM's elements and events fit these shapes, and so do plain objects
 * in a test; the one thing read from the page is which element a click focused, and a test passes that in.
 *
 * A key is the page's unless what has focus uses it: a field takes every key; a dialog or a menu has its own keys;
 * a focused button or link is pressed by Space and Enter, and from the keyboard it may be steered with the arrows,
 * Home and End; a piece focused from the keyboard may be in the middle of a move (Space, the arrows, Space), so it
 * keeps every key but Escape. A click focuses a button or the piece under it too (Chrome does), but that focus is
 * not where the hands are: there only Space and Enter stay the control's (`focusOrigin.ts` says which focus came
 * from a click). Letters are never a button's.
 */
import { useEffect, useEffectEvent } from 'react'
import { focusedByClick } from './focusOrigin'

/** The part of an element the filter reads. */
export interface KeyTarget {
  readonly tagName: string
  readonly parentElement: KeyTarget | null
  /** True inside a `contenteditable` (the DOM's own, inherited); absent on SVG. */
  readonly isContentEditable?: boolean
  getAttribute(name: string): string | null
}

/** The part of a keydown the filter reads. */
export interface KeyPress {
  readonly key: string
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
  readonly target: unknown
}

/** Keys that press a focused button, link or piece. */
const PRESS = new Set([' ', 'Enter'])
/** Keys that move inside a focused control. */
const STEER = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'])
const FIELDS = new Set(['INPUT', 'SELECT', 'TEXTAREA'])

const isTarget = (x: unknown): x is KeyTarget => typeof x === 'object' && x !== null && 'tagName' in x && 'getAttribute' in x

const isField = (el: KeyTarget) => FIELDS.has(el.tagName) || el.isContentEditable === true
// A <dialog>, or a popover drawn as a div with the dialog role (the settings gear's), or a menu.
const isPopup = (el: KeyTarget) => el.tagName === 'DIALOG' || el.getAttribute('role') === 'dialog' || el.getAttribute('role') === 'menu'
// react-chessboard's pieces are dnd-kit draggables (div role="button"), on squares marked data-square.
const isPiece = (el: KeyTarget) => el.getAttribute('aria-roledescription') === 'draggable' || el.getAttribute('data-square') !== null
const isControl = (el: KeyTarget) => el.tagName === 'BUTTON' || (el.tagName === 'A' && el.getAttribute('href') !== null)

/**
 * True when a window shortcut must leave this key alone (see the module's note). `clicked`: the element focused by a
 * click, if it still has focus (the page's, by default).
 */
export function ignoreKey(e: KeyPress, clicked: unknown = focusedByClick()): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return true
  if (!isTarget(e.target)) return false
  // The nearest piece or control decides, unless a field, a dialog or a menu holds it.
  let held: 'piece' | 'control' | null = null
  for (let el: KeyTarget | null = e.target; el !== null; el = el.parentElement) {
    if (isField(el) || isPopup(el)) return true
    held ??= isPiece(el) ? 'piece' : isControl(el) ? 'control' : null
  }
  if (held === null) return false
  const keyboard = e.target !== clicked
  if (held === 'piece') return PRESS.has(e.key) || (keyboard && e.key !== 'Escape')
  return PRESS.has(e.key) || (keyboard && STEER.has(e.key))
}

/** A one-key shortcut (H, S, F, M, ?, /): that key in either case, not held down, where the filter passes it. */
export function isShortcut(e: KeyPress & { readonly repeat: boolean }, key: string, clicked: unknown = focusedByClick()): boolean {
  return e.key.toLowerCase() === key && !e.repeat && !ignoreKey(e, clicked)
}

/**
 * A study page's window key handler, through the one filter: `handler` sees only the keys `ignoreKey` passes (a
 * shortcut still asks `isShortcut`, for its letter and a key held down). Subscribed once; it reads the latest render.
 */
export function useWindowKey(handler: (e: KeyboardEvent) => void): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!ignoreKey(e)) handler(e)
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}

/** The screens of the study page, each with its own keys. */
export type KeysScreen = 'explore' | 'practice' | 'game'

/** One row of the "?" sheet: its keys (or a mouse gesture) and a two-word action. */
export interface KeyRow {
  keys: string[]
  action: string
  mouse?: boolean
}

/**
 * Your marks on any board you can point at (ui-ux 8.7): a right-click rings a square, a right-drag draws an arrow,
 * green, or red with Shift (or Ctrl), blue with Alt (or Meta).
 */
const MARKS: KeyRow[] = [
  { keys: ['Right-click'], action: 'Mark square', mouse: true },
  { keys: ['Right-drag'], action: 'Draw arrow', mouse: true },
  { keys: ['Shift', 'Alt'], action: 'Red, blue' },
]

/** "/" opens the move field on your move (ui-ux 8.2). */
const TYPE_A_MOVE: KeyRow = { keys: ['/'], action: 'Type a move' }

/** What the "?" sheet lists on each screen: only that screen's keys. */
export const SCREEN_KEYS: Record<KeysScreen, KeyRow[]> = {
  explore: [
    { keys: ['←', '→'], action: 'Back, forward' },
    { keys: ['Home', 'End'], action: 'First, last' },
    { keys: ['F'], action: 'Flip board' },
    { keys: ['V'], action: 'Voice coach' },
    { keys: ['M'], action: 'Sound on/off' },
    ...MARKS,
  ],
  practice: [
    { keys: ['←', '→'], action: 'Step back, forward' },
    { keys: ['Home', 'End'], action: 'First, live' },
    { keys: ['Space', 'Enter', '→'], action: 'Skip replay' },
    { keys: ['Enter'], action: 'Next line' },
    TYPE_A_MOVE,
    { keys: ['W'], action: 'Why' },
    { keys: ['H'], action: 'Show hint' },
    { keys: ['S'], action: 'Skip line' },
    { keys: ['V'], action: 'Voice coach' },
    { keys: ['Esc'], action: 'Close note' },
    { keys: ['M'], action: 'Sound on/off' },
    ...MARKS,
  ],
  game: [TYPE_A_MOVE, { keys: ['M'], action: 'Sound on/off' }, ...MARKS],
}
