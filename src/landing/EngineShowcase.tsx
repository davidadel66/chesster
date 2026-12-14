import { use, useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { loadOpening } from '../data/registry'
import { EvalBar } from '../components/EvalBar'
import { MoveNote } from '../components/MoveNote'
import { Board } from '../components/StudyBoard'
import type { OpeningConfig } from '../openings'
import { formatEval, moveKey, positionKey } from '../tree/annotations'
import { moveLabel, replayUcis } from '../tree/format'

export const ARROW_DELAY_MS = 400
const LAST_MOVE: CSSProperties = { background: 'var(--last-move)' }

/** "Stockfish 19 (npm …)" → "Stockfish 19". */
const engineName = (engine: string) => engine.split(' (')[0]

/**
 * §02's visual (inventory §2.3): the position after the trunk on the landing's only react-chessboard, its real
 * eval, the engine caption and the real note. An arrow from the bishop to f7 draws in 400ms after the reveal.
 * Needs the opening's data (it suspends; the landing gives it its own ErrorBoundary).
 */
export function EngineShowcase({ config, active }: { config: OpeningConfig; active: boolean }) {
  const { evals, notes } = use(loadOpening(config.id))
  const [arrow, setArrow] = useState(false)
  useEffect(() => {
    if (!active) return
    const timer = setTimeout(() => setArrow(true), ARROW_DELAY_MS)
    return () => clearTimeout(timer)
  }, [active])

  const line = replayUcis(config.trunk)
  const last = line.length - 1
  const fen = line[last].fen
  const evaluation = evals.evals[positionKey(fen)]
  const note = notes.notes[moveKey(last > 0 ? line[last - 1].fen : DEFAULT_POSITION, line[last].uci)]
  const from = line[last].uci.slice(0, 2)
  const to = line[last].uci.slice(2, 4)

  return (
    <div className="engine-visual">
      <div className="engine-board-row">
        <EvalBar evaluation={evaluation} />
        <div className="engine-board">
          <Board
            fen={fen}
            inert
            options={{
              id: 'landing-engine',
              allowDragging: false,
              allowDrawingArrows: false,
              squareStyles: { [from]: LAST_MOVE, [to]: LAST_MOVE },
              // Coloured by CSS (.engine-board): react-chessboard draws arrows with SVG attributes.
              arrows: arrow ? [{ startSquare: 'c4', endSquare: 'f7', color: 'currentColor' }] : [],
            }}
          />
        </div>
      </div>
      <div className="engine-caption">
        <span className="eval-chip">{evaluation ? formatEval(evaluation) : '–'}</span>
        <span>
          {engineName(evals.engine)} · depth {evals.depth}
        </span>
      </div>
      <MoveNote className="engine-note" label={moveLabel(last, line[last].san)} note={note} />
    </div>
  )
}
