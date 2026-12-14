import { useEffect, useEffectEvent } from 'react'
import type { RefObject } from 'react'
import { ignoreKey } from '../keys'

interface PopoverParts {
  /** The toggle and the popover together: a press inside is the popover's own. */
  wrap: RefObject<HTMLElement | null>
  /** The button that opens it: Escape gives it focus back. */
  toggle: RefObject<HTMLElement | null>
  /** What takes focus as it opens (its current item, say); nothing moves when it gives none. */
  initialFocus?: () => HTMLElement | null | undefined
}

/**
 * A popover under a toggle (the chapter picker, the games' picker, the settings gear): while `open`, focus goes to
 * its first stop, a press outside closes it, and Escape closes it and gives focus back to the toggle. The press is
 * heard in the capture phase: the tree's canvas (d3-zoom) and a touch board (react-chessboard's touchend) stop a
 * press from reaching the document. Escape is its own wherever focus is inside it; outside, the key filter decides
 * (a field, or a dialog over the page, keeps it).
 */
export function usePopover(open: boolean, close: () => void, { wrap, toggle, initialFocus }: PopoverParts): void {
  const onPointer = useEffectEvent((e: PointerEvent) => {
    if (!wrap.current?.contains(e.target as Node)) close()
  })
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    if (!wrap.current?.contains(e.target as Node) && ignoreKey(e)) return
    close()
    toggle.current?.focus()
  })
  const focusFirst = useEffectEvent(() => initialFocus?.()?.focus())
  useEffect(() => {
    if (!open) return
    focusFirst()
    const pointer = (e: PointerEvent) => onPointer(e)
    const key = (e: KeyboardEvent) => onKey(e)
    document.addEventListener('pointerdown', pointer, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', pointer, true)
      document.removeEventListener('keydown', key)
    }
  }, [open])
}
