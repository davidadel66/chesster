/**
 * Where the focus came from (ui-ux 4.4): the element that last took focus from a click, while it keeps it and
 * the keyboard hasn't taken it over. Chrome focuses a clicked button, and the piece under a click on the board,
 * so focus alone doesn't say where the hands are; and `:focus-visible` can't tell at a keydown, since a key
 * pressed makes the focused element match it before any handler runs. So it is read as focus arrives: a click's
 * focus doesn't match it, a Tab's (or a script's after a key) does.
 */
let clicked: EventTarget | null = null

/** The element focused by the last click, or null once focus came from the keyboard or Space or Enter pressed it. */
export function focusedByClick(): EventTarget | null {
  return clicked
}

/** Listens for focus arriving (once, at startup). */
export function trackFocusOrigin(doc: Document): void {
  doc.addEventListener(
    'focusin',
    (e) => {
      clicked = e.target instanceof Element && !e.target.matches(':focus-visible') ? e.target : null
    },
    true,
  )
  // Space or Enter on the clicked control is the keyboard taking it over (a piece picked up to move by keys).
  doc.addEventListener(
    'keydown',
    (e) => {
      if (e.target === clicked && (e.key === ' ' || e.key === 'Enter')) clicked = null
    },
    true,
  )
}
