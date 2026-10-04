import type { ReactNode } from 'react'

/**
 * Numbered `<li>` rows for a line from the initial position, lichess-style: row k holds `k+1.`, White's
 * move (line index 2k), then Black's (2k+1) when it has been played. The caller supplies the `<ol>`.
 */
export function MoveRows({ sans, renderMove }: { sans: string[]; renderMove: (i: number, san: string) => ReactNode }) {
  return Array.from({ length: Math.ceil(sans.length / 2) }, (_, k) => (
    <li key={k} className="move-row">
      <span className="move-no">{k + 1}.</span>
      {renderMove(2 * k, sans[2 * k])}
      {2 * k + 1 < sans.length && renderMove(2 * k + 1, sans[2 * k + 1])}
    </li>
  ))
}
