import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { DEFAULT_POSITION } from 'chess.js'
import { EVALS, NOTES } from '../data/tree'
import { moveKey, positionKey } from '../tree/annotations'
import { formatPercent, lineMoves, moveLabel } from '../tree/format'
import type { BandTree, OpeningTree, TreeNode } from '../tree/types'
import { MoveNote } from './MoveNote'
import { StudyBoard } from './StudyBoard'

export const REPLAY_START_DELAY_MS = 500
export const REPLAY_STEP_MS = 900
export const BOARD_ANIMATION_MS = 300

const HIGHLIGHT: CSSProperties = { background: 'rgba(255,255,0,0.4)' }

/** Cursor of the parent's position (the move before the node's opponent move); null for root (no replay). */
function replayStart(node: TreeNode, lineLength: number): number | null {
  if (node.parentId === null) return null
  return lineLength - 1 - (node.learnerMove ? 2 : 1)
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface ExplorePanelProps {
  tree: OpeningTree
  band: BandTree
  nodeId: string
}

/**
 * Remounted (via `key`) whenever the band or selected node changes, which resets the cursor. A branch node
 * replays on mount: the parent's position, then Black's move, then White's reply (unless reduced motion).
 */
export function ExplorePanel({ tree, band, nodeId }: ExplorePanelProps) {
  const node = band.nodes[nodeId]
  const moves = useMemo(() => lineMoves(tree, band, nodeId), [tree, band, nodeId])
  const last = moves.length - 1
  const start = replayStart(node, moves.length)
  const [reducedMotion] = useState(prefersReducedMotion)
  const canReplay = start !== null && !reducedMotion
  const [cursor, setCursor] = useState(() => (canReplay ? start : last))
  const [autoplay, setAutoplay] = useState(canReplay)

  // One step per timer: the first after REPLAY_START_DELAY_MS, later ones every REPLAY_STEP_MS, until `last`.
  useEffect(() => {
    if (!autoplay) return
    const timer = setTimeout(
      () => {
        setCursor(cursor + 1)
        if (cursor + 1 >= last) setAutoplay(false)
      },
      cursor === start ? REPLAY_START_DELAY_MS : REPLAY_STEP_MS,
    )
    return () => clearTimeout(timer)
  }, [autoplay, cursor, start, last])

  /** Manual navigation cancels the replay for good, then applies its own cursor change. */
  const navigate = (next: number | ((c: number) => number)) => {
    setAutoplay(false)
    setCursor(next)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const next: Record<string, (c: number) => number> = {
        ArrowLeft: (c) => Math.max(-1, c - 1),
        ArrowRight: (c) => Math.min(last, c + 1),
        Home: () => -1,
        End: () => last,
      }
      if (!Object.hasOwn(next, e.key)) return
      setAutoplay(false)
      setCursor(next[e.key])
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [last])

  // Keep the current move visible in the scrollable move list (a DOM side effect, not state).
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    if (cursor < 0) return
    listRef.current?.querySelector('[aria-current="step"]')?.scrollIntoView({ block: 'nearest' })
  }, [cursor])

  const replay = () => {
    if (start === null) return
    setCursor(start)
    setAutoplay(true)
  }

  const openingName = node.opening ? `${node.opening.eco} ${node.opening.name}` : 'Unnamed line'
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
        options={{
          id: 'explore',
          allowDragging: false,
          squareStyles,
          showAnimations: true,
          animationDurationInMs: BOARD_ANIMATION_MS,
        }}
      />

      <div className="info-panel">
        <MoveNote
          label={current ? moveLabel(cursor, current.san) : null}
          note={current ? NOTES.notes[moveKey(fenBefore, current.uci)] : undefined}
        />

        <div className="info-controls">
          <h2 data-testid="panel-opening" className="panel-opening" title={openingName}>
            {openingName}
          </h2>
          <p className="panel-stats">
            {formatPercent(node.pathShare)} of games at this level · {node.games.toLocaleString('en-US')} games
          </p>

          <div className="step-buttons">
            <button type="button" data-testid="step-start" disabled={cursor === -1} onClick={() => navigate(-1)}>
              ⏮
            </button>
            <button
              type="button"
              data-testid="step-prev"
              disabled={cursor === -1}
              onClick={() => navigate((c) => Math.max(-1, c - 1))}
            >
              ← Prev
            </button>
            <button
              type="button"
              data-testid="step-next"
              disabled={cursor === last}
              onClick={() => navigate((c) => Math.min(last, c + 1))}
            >
              Next →
            </button>
            <button type="button" data-testid="step-end" disabled={cursor === last} onClick={() => navigate(last)}>
              ⏭
            </button>
            {start !== null && (
              <button type="button" data-testid="replay-branch" disabled={reducedMotion} onClick={replay}>
                ↻ Replay
              </button>
            )}
          </div>

          <ol ref={listRef} data-testid="line-moves" className="line-moves">
            {moves.map((m, i) => (
              <li
                key={i}
                data-testid="line-move"
                aria-current={i === cursor ? 'step' : undefined}
                onClick={() => navigate(i)}
              >
                {moveLabel(i, m.san)}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </>
  )
}
