import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { sideOpenings } from '../openings'
import type { OpeningConfig, Side } from '../openings'
import { dueCount } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { learnHash } from '../route'

const SIDES: { side: Side; label: string }[] = [
  { side: 'white', label: 'White' },
  { side: 'black', label: 'Black' },
]

interface OpeningSwitcherProps {
  /** The opening on screen: its name is the h1's text, and it is marked in the list. */
  current: OpeningConfig
  /** Where a pick goes: the same mode (a bot game's is Practice). */
  mode: 'explore' | 'practice'
  /** Your record: each opening's moves due, from its index (no trees). */
  progress: Progress
}

/**
 * The study header's h1 as a menu button (ui-ux 4.3): the opening's name, and a quiet chevron. It opens the one
 * overlay under it: every available opening in two groups, White and Black, each with its moves due (none shown
 * at 0), the current one marked. A pick opens that opening in the same mode; the current one only closes the menu.
 * Enter or Space opens it on the current opening, ↓ and ↑ move (round the ends), Home and End jump, Enter picks,
 * Escape closes it and gives focus back to the h1; Tab or a click outside closes it.
 */
export function OpeningSwitcher({ current, mode, progress }: OpeningSwitcherProps) {
  const [openedAt, setOpenedAt] = useState<number | null>(null) // when it opened: the due counts are as of then
  const open = openedAt !== null
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()

  const items = () => [...(list.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
  const close = (refocus: boolean) => {
    setOpenedAt(null)
    if (refocus) button.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    list.current?.querySelector<HTMLElement>('[aria-current="page"]')?.focus()
    // In the capture phase: the tree's canvas stops a press on it from reaching the document.
    const outside = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpenedAt(null)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const all = items()
    const at = all.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => all[(i + all.length) % all.length]?.focus()
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(all.length - 1)
    else if (e.key === 'Escape') close(true)
    else if (e.key === 'Tab') return close(false)
    else if (e.key === ' ') (document.activeElement as HTMLElement | null)?.click()
    else return
    e.preventDefault()
  }

  // ↓ or ↑ on the closed button opens it too (the menu button pattern).
  const onButtonKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (open || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
    e.preventDefault()
    setOpenedAt(Date.now())
  }

  return (
    <div className="opening-switcher" ref={wrap}>
      <h1>
        <button
          ref={button}
          type="button"
          className="opening-switch"
          data-testid="opening-switch"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? `${id}-menu` : undefined}
          onClick={() => (open ? close(false) : setOpenedAt(Date.now()))}
          onKeyDown={onButtonKey}
        >
          <span className="opening-switch-name">{current.name}</span>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M2 3.5l3 3 3-3" />
          </svg>
        </button>
      </h1>
      {open && (
        <div ref={list} id={`${id}-menu`} className="opening-menu" role="menu" aria-label="Openings" data-testid="opening-menu" onKeyDown={onMenuKey}>
          {SIDES.map(({ side, label }) => (
            <div key={side} className="opening-menu-side">
              <div className="opening-menu-label" aria-hidden="true">
                {label}
              </div>
              <div role="group" aria-label={label}>
                {sideOpenings(side).map((o) => {
                  const due = dueCount(progress, o.id, openedAt)
                  const here = o.id === current.id
                  return (
                    <a
                      key={o.id}
                      role="menuitem"
                      tabIndex={-1}
                      href={learnHash(o.id, undefined, mode === 'practice' ? 'practice' : undefined)}
                      data-opening={o.id}
                      aria-label={due > 0 ? `${o.name}, ${due} due` : undefined}
                      aria-current={here ? 'page' : undefined}
                      onClick={(e) => {
                        if (!here) return
                        e.preventDefault()
                        close(true)
                      }}
                    >
                      <span className="opening-menu-name">{o.name}</span>
                      {due > 0 && <span className="opening-menu-due">{due} due</span>}
                    </a>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
