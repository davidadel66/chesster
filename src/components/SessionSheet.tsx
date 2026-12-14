import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

interface SheetNameProps {
  /** The sheet is open. */
  open: boolean
  onOpen: () => void
  /** The sheet's id, for `aria-controls` while it is open. */
  sheetId: string
  children: ReactNode
}

/**
 * On a phone, the line's name is the button that opens the session's sheet (ui-ux 19, ADR 0017): the name as it
 * reads, with a small chevron after it, a 44px target.
 */
export function SheetName({ open, onOpen, sheetId, children }: SheetNameProps) {
  return (
    <button type="button" className="sheet-name" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? sheetId : undefined} onClick={onOpen}>
      {children}
      <svg className="sheet-name-chevron" width="12" height="12" viewBox="0 0 10 10" aria-hidden="true">
        <path d="M2 3.5l3 3 3-3" />
      </svg>
    </button>
  )
}

interface SessionSheetProps {
  id: string
  /** What the sheet is, for screen readers ("Session"). */
  label: string
  /** Closed: by Escape, a tap outside it, or the caller once a control in it is used. */
  onClose: () => void
  children: ReactNode
}

/**
 * The session's controls on a phone (ui-ux 19, ADR 0017): a modal sheet from the bottom on the one overlay style,
 * mounted while open. Escape or a tap outside it (on the backdrop) closes it, and focus goes back to the name.
 */
export function SessionSheet({ id, label, onClose, children }: SessionSheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      id={id}
      className="session-sheet"
      data-testid="session-sheet"
      aria-label={label}
      onClose={onClose}
      // The sheet's content fills it, so a click on the dialog itself is a click on its backdrop.
      onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
    >
      <div className="session-sheet-body">{children}</div>
    </dialog>
  )
}
