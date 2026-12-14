import { useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { parseTypedMove } from '../practice/typedMove'
import type { TypedMove as TypedRead } from '../practice/typedMove'

/** Why an entry was refused, for a screen reader (the field only shakes and is marked invalid on screen). */
const REFUSED: Record<Extract<TypedRead, { error: string }>['error'], string> = {
  illegal: 'Not a legal move',
  ambiguous: 'Which piece?',
  empty: 'Type a move',
}

/**
 * The field "/" opens on your move (ui-ux 8.2), at the start of the foot's left slot, focused. Enter plays the move
 * typed (SAN or UCI, `parseTypedMove`) through `onMove`, the path a drop takes; an illegal or ambiguous entry shakes
 * the field and marks it (`aria-invalid`) until the text changes, and it stays open; a screen reader hears why from a
 * visually hidden status the field points to (`aria-describedby`). Escape or a click elsewhere closes it
 * (`onClose`); Escape gives focus back to where it was. No text on screen beyond its placeholder.
 */
export function TypedMove({ fen, onMove, onClose }: { fen: string; onMove: (uci: string) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [misses, setMisses] = useState(0) // entries refused since the text last changed (0: none)
  const [shakes, setShakes] = useState(0) // every refusal, so each one shakes again
  const [said, setSaid] = useState('') // why the last entry was refused, until the text changes
  const saidId = useId()
  const [back] = useState(() => document.activeElement) // what had focus before it opened
  const closing = useRef(false)

  const close = (refocus: boolean) => {
    closing.current = true
    onClose()
    if (refocus && back instanceof HTMLElement && back !== document.body && back.isConnected) back.focus()
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      close(true)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const read = parseTypedMove(fen, text)
      if ('uci' in read) {
        closing.current = true
        onMove(read.uci)
      } else {
        setMisses((n) => n + 1)
        setShakes((n) => n + 1)
        // A no-break space after a repeat, so the same reason is a new message and is said again.
        setSaid((was) => (was === REFUSED[read.error] ? `${REFUSED[read.error]}\u00a0` : REFUSED[read.error]))
      }
    }
  }
  return (
    <>
      <input
        className="typed-move"
        type="text"
        aria-label="Type a move"
        placeholder="e.g. Nf3"
        autoFocus
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        value={text}
        aria-invalid={misses > 0 || undefined}
        aria-describedby={saidId}
        data-shake={shakes === 0 ? undefined : shakes % 2 === 1 ? 'a' : 'b'}
        onChange={(e) => {
          setText(e.target.value)
          setMisses(0)
          setSaid('')
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (!closing.current) close(false)
        }}
      />
      <span className="visually-hidden" role="status" id={saidId} data-testid="typed-move-said">
        {said}
      </span>
    </>
  )
}
