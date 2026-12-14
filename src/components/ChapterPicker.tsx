import { useEffect, useRef, useState } from 'react'
import type { Ref } from 'react'
import type { ChapterStatus } from '../practice/chapters'
import { Unbroken } from './Unbroken'

interface ChapterPickerProps {
  chapters: ChapterStatus[]
  /** The chapter new lines come from; null when every chapter is learned and none is picked. */
  current: string | null
  onPick: (id: string) => void
}

/** "{learned} of {total} lines", with "· {n} due" when some are. */
const progressText = (s: ChapterStatus): string => `${s.learned} of ${s.total} lines${s.due > 0 ? ` · ${s.due} due` : ''}`

/**
 * The chapter (practice-chapters): the session list's heading, or a row of the Practice header where the side
 * panels are not. Its name and lines learned; it opens the list of every chapter, most played first: its name,
 * then its reply and its progress on a row under it. Picking one makes it where new lines come from.
 */
export function ChapterPicker({ chapters, current, onPick }: ChapterPickerProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!open) return
    const list = listRef.current
    ;(list?.querySelector<HTMLButtonElement>('[aria-current="true"]') ?? list?.querySelector<HTMLButtonElement>('button'))?.focus()
    const outside = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  if (chapters.length === 0) return null
  const shown = chapters.find((s) => s.chapter.id === current) ?? null
  return (
    <div className="chapter-picker" ref={ref}>
      <button
        ref={toggle}
        type="button"
        className="chapter-toggle"
        data-testid="chapter-toggle"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="visually-hidden">Chapter: </span>
        <span className="chapter-name" data-testid="chapter-name">
          <Unbroken text={shown?.chapter.name ?? 'Chapters'} />
        </span>
        {shown && (
          <>
            <span className="chapter-sep" aria-hidden="true">
              ·
            </span>
            <span className="chapter-progress" data-testid="chapter-progress">
              {shown.learned} of {shown.total}
              <span className="visually-hidden"> lines learned</span>
            </span>
          </>
        )}
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <ChapterList
          ref={listRef}
          chapters={chapters}
          current={current}
          onPick={(id) => {
            setOpen(false)
            toggle.current?.focus()
            if (id !== current) onPick(id)
          }}
        />
      )}
    </div>
  )
}

interface ChapterListProps {
  chapters: ChapterStatus[]
  current: string | null
  /** A chapter tapped (the current one too: the caller decides whether that changes anything). */
  onPick: (id: string) => void
  ref?: Ref<HTMLUListElement>
}

/**
 * Every chapter, most played first: its name, then its reply and its progress on a row under it, the current one
 * marked. The chapter picker's popover, and the session sheet on a phone (ui-ux 19), where it is always open.
 */
export function ChapterList({ chapters, current, onPick, ref }: ChapterListProps) {
  return (
    <ul className="chapter-list" ref={ref} data-testid="chapter-list" aria-label="Chapters">
      {chapters.map((s) => (
        <li key={s.chapter.id}>
          <button
            type="button"
            data-testid="chapter-option"
            data-chapter={s.chapter.id}
            data-done={s.done || undefined}
            aria-current={s.chapter.id === current ? 'true' : undefined}
            onClick={() => onPick(s.chapter.id)}
          >
            <span className="chapter-option-name">
              <Unbroken text={s.chapter.name} />
            </span>
            {s.chapter.name !== s.chapter.reply && !s.chapter.name.endsWith(s.chapter.reply) && (
              <span className="chapter-option-reply">
                {' '}
                <Unbroken text={s.chapter.reply} />
              </span>
            )}
            <span className="chapter-option-progress">{progressText(s)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
