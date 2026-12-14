/**
 * Runs of text that must never break across two lines (ui-ux 1.8): a move ("7…Ke6", "3.Bc4", "4…Bc5?"), which a
 * browser would break after its "…", and a hyphenated word ("c-file", "d-pawn", "Caro-Kann"). Pure.
 */
export interface TextPart {
  text: string
  /** A run that never breaks; null for text that may. */
  token: 'move' | 'word' | null
}

/** A numbered move (the number, its "." or "…", and the SAN up to the next space), or a hyphenated word. */
const TOKEN = /(\d+(?:\.|…)\S+)|[\p{L}\d]+(?:-[\p{L}\d]+)+/gu

/** `text` split into what may break and the tokens that never do; the parts join back to `text`. Moves and words alike. */
export function splitMoves(text: string): TextPart[] {
  const parts: TextPart[] = []
  let at = 0
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > at) parts.push({ text: text.slice(at, m.index), token: null })
    parts.push({ text: m[0], token: m[1] === undefined ? 'word' : 'move' })
    at = m.index + m[0].length
  }
  if (at < text.length) parts.push({ text: text.slice(at), token: null })
  return parts
}
