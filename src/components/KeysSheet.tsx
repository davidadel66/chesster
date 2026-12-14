import { useEffect, useEffectEvent, useId, useRef } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import { isShortcut, SCREEN_KEYS } from '../keys'
import type { KeysScreen } from '../keys'

/**
 * The "?" sheet (ui-ux 4.4): a small modal dialog, the one overlay, listing only the current screen's keys in two
 * columns, the keys and a two-word action. "?" opens it wherever the key filter passes the key; "?", Escape, the
 * close button or a click outside it closes it, and focus goes back to where it was. While it is open the page's
 * keys wait (it keeps every key it is given).
 */
export function KeysSheet({ screen }: { screen: KeysScreen }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const back = useRef<Element | null>(null) // what had focus before it opened
  const titleId = useId()

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const d = dialog.current
    if (d === null || d.open || !isShortcut(e, '?')) return
    e.preventDefault()
    back.current = document.activeElement
    d.showModal()
    d.focus() // the sheet itself, not its close button: no ring on the × as it opens
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const close = () => dialog.current?.close()
  // Closed any way (Escape is the dialog's own): focus goes back.
  const onClose = () => {
    const to = back.current
    back.current = null
    if (to instanceof HTMLElement && to.isConnected) to.focus()
  }
  // Its keys stay its own: "?" closes it, and nothing reaches the page's handlers under it.
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDialogElement>) => {
    e.stopPropagation()
    if (e.key === '?' && !e.repeat) {
      e.preventDefault()
      close()
    }
  }
  // The dialog's own box is only its backdrop: the sheet's body fills it.
  const onClick = (e: ReactMouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) close()
  }

  return (
    <dialog
      ref={dialog}
      className="keys-sheet"
      data-testid="keys-sheet"
      aria-labelledby={titleId}
      tabIndex={-1}
      onClose={onClose}
      onKeyDown={onKeyDown}
      onClick={onClick}
    >
      <div className="keys-sheet-body">
        <div className="keys-sheet-head">
          <h2 id={titleId}>Shortcuts</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M3 3l8 8M11 3l-8 8" />
            </svg>
          </button>
        </div>
        <dl className="keys-list">
          {SCREEN_KEYS[screen].map((row) => (
            <div className="keys-row" key={row.action}>
              <dt>
                {row.mouse ? (
                  <span className="keys-mouse">{row.keys.join(' ')}</span>
                ) : (
                  row.keys.map((k) => <kbd key={k}>{k}</kbd>)
                )}
              </dt>
              <dd>{row.action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </dialog>
  )
}
