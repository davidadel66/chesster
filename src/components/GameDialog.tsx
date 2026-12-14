import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { Chess } from 'chess.js'
import { RESULT_LABEL, SPEED_LABEL, STAGE_LABEL, formatPercent, openingLabel } from '../analysis/aggregate'
import type { AnalysedGame } from '../analysis/aggregate'
import { GRADE_LABEL, SITE_LABEL, gameDate, gameDrill, gameUrl, moveSentence, stepDot } from '../analysis/oneGame'
import type { DrillMove } from '../analysis/oneGame'
import type { Side } from '../openings'
import { moveLabel, playUci } from '../tree/format'
import { MiniBoard } from './MiniBoard'
import { Board } from './StudyBoard'
import { WinChart } from './WinChart'

const LAST_MOVE: CSSProperties = { background: 'var(--last-move)' }

interface GameDialogProps {
  game: AnalysedGame
  /** The move to show first (Show game's target, or the list's first graded move in the focused stage); null: none. */
  ply: number | null
  /** For the date's year. */
  now: number
  onClose: () => void
}

/**
 * One game (game-analysis spec "One game"), a modal dialog: the header (date, site, speed, ratings, opening as
 * side, result), your accuracy per stage, the winning-chances chart, and the picked move: its grade, what you
 * played against the best move, and the two boards. ←/→ step between your graded moves; Escape and Close close it.
 * Its chrome is text (ui-ux 09): the site as a link, Close and the steps as bare icons, the accuracies split by
 * hairlines.
 */
export function GameDialog({ game: analysed, ply, now, onClose }: GameDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const drill = useMemo(() => gameDrill(analysed), [analysed])
  const [picked, setPicked] = useState<number | null>(ply)
  const { id, game } = analysed

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const step = (dir: 1 | -1) => {
    const next = stepDot(drill.dots, picked, dir)
    if (next !== null) setPicked(next)
  }
  const onKey = (e: KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (dir === 0) return
    e.preventDefault()
    step(dir)
  }

  const opponent = game.side === 'white' ? 'black' : 'white'
  const yours = game.ratings?.[game.side]
  const theirs = game.ratings?.[opponent]
  const meta = [
    gameDate(game.playedAt, now),
    SITE_LABEL[game.source],
    game.speed ? SPEED_LABEL[game.speed] : null,
    yours != null && theirs != null ? `You ${yours} v ${theirs}` : null,
  ].filter(Boolean)
  const url = gameUrl(id, game)
  const move = picked === null ? null : (drill.moves[picked] ?? null)
  const hasPrev = stepDot(drill.dots, picked, -1) !== null
  const hasNext = stepDot(drill.dots, picked, 1) !== null

  return (
    <dialog ref={ref} className="game-dialog" data-testid="game-dialog" aria-labelledby="game-dialog-title" onClose={onClose} onKeyDown={onKey}>
      <header className="game-dialog-head">
        <div className="game-dialog-title">
          <div className="game-dialog-meta" data-testid="game-dialog-meta">
            {meta.join(' · ')}
          </div>
          <h2 id="game-dialog-title" data-testid="game-dialog-heading">
            {openingLabel(game.openingId)} · {RESULT_LABEL[game.result]}
          </h2>
        </div>
        <div className="game-dialog-actions">
          {url && (
            <a className="game-dialog-site" href={url} target="_blank" rel="noreferrer" data-testid="game-dialog-site">
              {SITE_LABEL[game.source]} ↗
            </a>
          )}
          <button type="button" className="icon-button game-dialog-close" aria-label="Close" data-testid="game-dialog-close" onClick={() => ref.current?.close()}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </header>
      <dl className="game-dialog-acc" data-testid="game-dialog-acc">
        {drill.bands.map(({ stage: s }) => (
          <div key={s} data-stage={s}>
            <dt>
              <span className="game-key" aria-hidden="true" />
              {STAGE_LABEL[s]}
            </dt>
            <dd>{formatPercent(drill.stageAccuracy[s])}</dd>
          </div>
        ))}
      </dl>
      <WinChart drill={drill} picked={picked} onPick={setPicked} />
      {move && (
        <div className="game-move" data-testid="game-move">
          <div className="game-move-text">
            <div className="game-move-nav">
              <span className="game-grade" data-grade={move.grade} data-testid="game-move-grade">
                {GRADE_LABEL[move.grade]}
              </span>
              <button type="button" className="icon-button game-step" aria-label="Previous" disabled={!hasPrev} data-testid="game-prev" onClick={() => step(-1)}>
                <span aria-hidden="true">←</span>
              </button>
              <button type="button" className="icon-button game-step" aria-label="Next" disabled={!hasNext} data-testid="game-next" onClick={() => step(1)}>
                <span aria-hidden="true">→</span>
              </button>
            </div>
            <p className="game-move-line" data-testid="game-move-line">
              {moveSentence(move)}
            </p>
          </div>
          <BoardPair move={move} orientation={game.side} />
        </div>
      )}
    </dialog>
  )
}

/**
 * The position after the move played beside the one after the best move.
 * `still`: static boards (the same squares and pieces, nothing to drag and no slide between positions), for a
 * pair that jumps between unrelated games.
 */
export function BoardPair({ move, orientation, still = false }: { move: DrillMove; orientation: Side; still?: boolean }) {
  const boards = [{ key: 'played', caption: 'Played', label: move.label, uci: move.uci }]
  if (move.bestUci !== null && move.bestSan !== null && move.bestUci !== move.uci) {
    boards.push({ key: 'best', caption: 'Best', label: moveLabel(move.ply, move.bestSan), uci: move.bestUci })
  }
  return (
    <div className="game-boards">
      {boards.map((b) => {
        const chess = new Chess(move.fenBefore)
        playUci(chess, b.uci)
        const [from, to] = [b.uci.slice(0, 2), b.uci.slice(2, 4)]
        return (
          <figure key={b.key} className="game-board" data-testid={`game-board-${b.key}`} data-fen={chess.fen()}>
            <figcaption>
              <span className="game-board-caption">{b.caption}</span> {b.label}
            </figcaption>
            {still ? (
              <div className="board-wrapper">
                <MiniBoard fen={chess.fen()} lastMove={[from, to]} orientation={orientation} />
              </div>
            ) : (
              <Board
                fen={chess.fen()}
                orientation={orientation}
                inert
                options={{ id: `game-${b.key}`, allowDragging: false, squareStyles: { [from]: LAST_MOVE, [to]: LAST_MOVE }, showNotation: false }}
              />
            )}
          </figure>
        )
      })}
    </div>
  )
}
