import { splitMoves } from '../practice/tokens'

/**
 * `text` with its moves ("7…Ke6") and hyphenated words ("c-file") kept whole (ui-ux 1.8): each in a span that
 * never wraps. The text itself is unchanged, so screen readers and text checks read the same string.
 */
export function Unbroken({ text }: { text: string }) {
  return (
    <>
      {splitMoves(text).map((part, i) =>
        part.token === null ? (
          part.text
        ) : (
          <span key={i} className={part.token === 'move' ? 'move-token' : 'word-token'}>
            {part.text}
          </span>
        ),
      )}
    </>
  )
}
