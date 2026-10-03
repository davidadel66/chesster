import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { EVALS, NOTES } from '../data/tree'
import { moveKey, positionKey } from '../tree/annotations'
import { formatPercent, lineMoves, moveLabel } from '../tree/format'
import type { BandTree, OpeningTree } from '../tree/types'
import { MoveNote } from './MoveNote'
import { StudyBoard } from './StudyBoard'

const HIGHLIGHT: CSSProperties = { background: 'rgba(255,255,0,0.4)' }

interface ExplorePanelProps {
  tree: OpeningTree
  band: BandTree
  nodeId: string
}

/** Remounted (via `key`) whenever the band or selected node changes, which resets the cursor. */
export function ExplorePanel({ tree, band, nodeId }: ExplorePanelProps) {
  const node = band.nodes[nodeId]
  const moves = useMemo(() => lineMoves(tree, band, nodeId), [tree, band, nodeId])
  const last = moves.length - 1
  const [cursor, setCursor] = useState(last)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setCursor((c) => Math.max(-1, c - 1))
      else if (e.key === 'ArrowRight') setCursor((c) => Math.min(last, c + 1))
      else if (e.key === 'Home') setCursor(-1)
      else if (e.key === 'End') setCursor(last)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [last])

  const current = cursor === -1 ? null : moves[cursor]
  const fen = current ? current.fen : DEFAULT_POSITION
  const fenBefore = cursor > 0 ? moves[cursor - 1].fen : DEFAULT_POSITION
  const squareStyles: Record<string, CSSProperties> = current
    ? { [current.uci.slice(0, 2)]: HIGHLIGHT, [current.uci.slice(2, 4)]: HIGHLIGHT }
    : {}

  return (
    <>
      <StudyBoard
        fen={fen}
        evaluation={EVALS.evals[positionKey(fen)]}
        options={{ id: 'explore', allowDragging: false, squareStyles }}
      />

      <div className="info-column">
        <h2 data-testid="panel-opening" className="panel-opening">
          {node.opening ? `${node.opening.eco} ${node.opening.name}` : 'Unnamed line'}
        </h2>
        <p className="panel-stats">
          Reached in {formatPercent(node.pathShare)} of games at this level
          <br />
          {node.games.toLocaleString('en-US')} games
        </p>

        <MoveNote
          label={current ? moveLabel(cursor, current.san) : null}
          note={current ? NOTES.notes[moveKey(fenBefore, current.uci)] : undefined}
        />

        <div className="step-buttons">
          <button type="button" data-testid="step-start" disabled={cursor === -1} onClick={() => setCursor(-1)}>
            ⏮
          </button>
          <button
            type="button"
            data-testid="step-prev"
            disabled={cursor === -1}
            onClick={() => setCursor((c) => Math.max(-1, c - 1))}
          >
            ← Prev
          </button>
          <button
            type="button"
            data-testid="step-next"
            disabled={cursor === last}
            onClick={() => setCursor((c) => Math.min(last, c + 1))}
          >
            Next →
          </button>
          <button type="button" data-testid="step-end" disabled={cursor === last} onClick={() => setCursor(last)}>
            ⏭
          </button>
        </div>

        <ol data-testid="line-moves" className="line-moves">
          {moves.map((m, i) => (
            <li
              key={i}
              data-testid="line-move"
              aria-current={i === cursor ? 'step' : undefined}
              onClick={() => setCursor(i)}
            >
              {moveLabel(i, m.san)}
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}
