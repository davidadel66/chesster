import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useOpeningData } from '../data/registry'
import { lichessAnalysisUrl } from '../game/score'
import { ignoreKey, isShortcut } from '../keys'
import { prefersReducedMotion } from '../motion'
import { useMoveSound } from '../sound/useMoveSound'
import { formatPercent, lineMoves, moveLabel } from '../tree/format'
import { oneTree } from '../tree/types'
import type { OpeningTree, TreeNode } from '../tree/types'
import { isMainLine, lineView, nodeAtPly, openingNameAt } from './lineView'
import { MaterialRow } from './MaterialRow'
import { MoveNote } from './MoveNote'
import { MoveRows } from './MoveRows'
import { ReplyChips } from './ReplyChips'
import { optionArrows, optionsAt } from './replyOptions'
import { StepIcon } from './StepIcon'
import { StudyBoard } from './StudyBoard'
import { useMediaQuery } from './useMediaQuery'

export const REPLAY_START_DELAY_MS = 500
export const REPLAY_STEP_MS = 900
export const BOARD_ANIMATION_MS = 300

/**
 * A short window (laptops, ui-ux 05): the board is limited by height, so the note leaves the board column for
 * the moves panel, under the opening. Not on phones, where everything is one column. The same breakpoints as
 * `--board-h` in App.css.
 */
export const SHORT_WINDOW = '(max-height: 820px) and (min-width: 761px)'

/** Cursor of the parent's position (the move before the node's opponent move); null for root (no replay). */
function replayStart(node: TreeNode, lineLength: number): number | null {
  if (node.parentId === null) return null
  return lineLength - 1 - (node.learnerMove ? 2 : 1)
}


interface ExplorePanelProps {
  tree: OpeningTree
  nodeId: string
  hoveredOption: string | null // the reply cell under the pointer (or focused): its arrow is highlighted
  onHoverOption: (id: string | null) => void
  onSelect: (id: string) => void // a reply cell picks that child node
  onPractise: (leafId: string) => void // "Practise this line" at the end of a line
  onPlayOn: (moves: string[]) => void // "Play on" at the end of a line: a bot game from the line's last position
  botRating?: number // the rating that game's bot would play at now (on "Play on" as `data-bot-rating`)
  treeToggle?: ReactNode // the "Tree" toggle, above the board, when the tree is a drawer (≤ 1180px)
  flipped: boolean // the board turned round (F, or the flip button): your opponent's side at the bottom
  onFlip: () => void
}

/**
 * Remounted (via `key`) whenever the selected node changes, which resets the cursor. A branch node
 * replays on mount: the parent's position, then Black's move, then White's reply (unless reduced motion).
 * Under the board, the replies at the cursor: picking one selects that child, so its two moves replay the same way.
 */
export function ExplorePanel({
  tree,
  nodeId,
  hoveredOption,
  onHoverOption,
  onSelect,
  onPractise,
  onPlayOn,
  botRating,
  treeToggle,
  flipped,
  onFlip,
}: ExplorePanelProps) {
  const { config, evals, notes } = useOpeningData()
  const graph = useMemo(() => oneTree(tree), [tree])
  const node = graph.nodes[nodeId]
  const moves = useMemo(() => lineMoves(tree, graph, nodeId), [tree, graph, nodeId])
  const last = moves.length - 1
  const start = replayStart(node, moves.length)
  const [reducedMotion] = useState(prefersReducedMotion)
  const canReplay = start !== null && !reducedMotion
  const [cursor, setCursor] = useState(() => (canReplay ? start : last))
  const [autoplay, setAutoplay] = useState(canReplay)
  // Board sound (ADR 0016): a step forward by one ply (→, a step icon, the branch replay) knocks as the piece lands.
  const shown = useMemo(() => moves.slice(0, cursor + 1).map((m) => m.uci), [moves, cursor])
  useMoveSound(shown, { landMs: BOARD_ANIMATION_MS })

  /**
   * Every cursor move. One that changes the row of replies also drops the hovered cell: it is gone from under the
   * pointer, and no pointer event says so (the tree would keep marking its node).
   */
  const moveCursor = (next: number) => {
    const rowOf = (c: number) => optionsAt(tree, graph, nodeId, c).node.id
    if (hoveredOption !== null && rowOf(next) !== rowOf(cursor)) onHoverOption(null)
    setCursor(next)
  }

  // One step per timer: the first after REPLAY_START_DELAY_MS, later ones every REPLAY_STEP_MS, until `last`.
  const advance = useEffectEvent(() => {
    moveCursor(cursor + 1)
    if (cursor + 1 >= last) setAutoplay(false)
  })
  useEffect(() => {
    if (!autoplay) return
    const timer = setTimeout(() => advance(), cursor === start ? REPLAY_START_DELAY_MS : REPLAY_STEP_MS)
    return () => clearTimeout(timer)
  }, [autoplay, cursor, start])

  /** Manual navigation cancels the replay for good, then applies its own cursor change. */
  const navigate = (next: number | ((c: number) => number)) => {
    setAutoplay(false)
    moveCursor(typeof next === 'function' ? next(cursor) : next)
  }

  // ← → Home End step through the line, F flips the board (ui-ux 4.4), through the one key filter.
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (isShortcut(e, 'f')) return onFlip()
    const next: Record<string, (c: number) => number> = {
      ArrowLeft: (c) => Math.max(-1, c - 1),
      ArrowRight: (c) => Math.min(last, c + 1),
      Home: () => -1,
      End: () => last,
    }
    if (Object.hasOwn(next, e.key) && !ignoreKey(e)) navigate(next[e.key])
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  // Keep the current move visible in the scrollable move list (a DOM side effect, not state). Only the list
  // scrolls: scrollIntoView would also scroll the window sideways on a narrow screen, shifting the header.
  const listRef = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const list = listRef.current
    const step = cursor < 0 ? null : list?.querySelector('[aria-current="step"]')
    if (!list || !step) return
    const l = list.getBoundingClientRect()
    const s = step.getBoundingClientRect()
    if (s.top < l.top) list.scrollTop += s.top - l.top
    else if (s.bottom > l.bottom) list.scrollTop += s.bottom - l.bottom
  }, [cursor])

  const replay = () => {
    if (start === null) return
    moveCursor(start)
    setAutoplay(true)
  }

  const openingName = node.opening ? node.opening.name : 'Unnamed line'
  // The note names the opening reached at the cursor, and badges the most-played reply.
  const atCursor = nodeAtPly(tree, graph, nodeId, cursor)
  // The replies at the cursor: cells under the board, and arrows when the board shows their position.
  const at = optionsAt(tree, graph, nodeId, cursor)
  const hovered = at.options.some((o) => o.id === hoveredOption) ? hoveredOption : null
  const view = lineView(moves, cursor, evals, notes)
  const arrows = at.onBoard ? optionArrows(at.options, hovered) : []
  // The board faces your side unless flipped; the material rows follow it: the top side's on top.
  const you = config.learner
  const opponent = you === 'white' ? 'black' : 'white'
  const bottom = flipped ? opponent : you
  const top = flipped ? you : opponent
  const noteInPanel = useMediaQuery(SHORT_WINDOW)
  const note = (
    <MoveNote
      className={noteInPanel ? 'study-note note-side' : 'study-note note-below'}
      label={view.label}
      note={view.note}
      name={atCursor ? openingNameAt(graph, atCursor, config.name) : undefined}
      mainLine={atCursor !== null && isMainLine(graph, atCursor)}
    />
  )

  return (
    <>
      <section className="study">
        {treeToggle && <div className="study-bar">{treeToggle}</div>}
        <StudyBoard
          fen={view.fen}
          evaluation={view.evaluation}
          orientation={bottom}
          options={{
            id: 'explore',
            allowDragging: false,
            squareStyles: view.squareStyles,
            showAnimations: true,
            animationDurationInMs: BOARD_ANIMATION_MS,
            arrows, // the replies' (Board draws every arrow opaque, its colour carrying its alpha)
          }}
        />
        <ReplyChips
          options={at.options}
          hoveredId={hovered}
          onHover={onHoverOption}
          onPick={onSelect}
          onPractise={() => onPractise(at.node.id)}
          onPlayOn={() => onPlayOn(moves.map((m) => m.uci))}
          botRating={botRating}
        />
        {!noteInPanel && note}
      </section>

      <aside className="moves-panel">
        <MaterialRow fen={view.fen} side={top} />

        <div className="opening-block">
          <h2 data-testid="panel-opening" className="panel-opening">
            {openingName}
          </h2>
          <p className="panel-stats">
            {formatPercent(node.pathShare)} of games · {node.games.toLocaleString('en-US')} games
          </p>
        </div>

        {noteInPanel && note}

        <div className="step-buttons">
          <button
            type="button"
            data-testid="step-start"
            aria-label="First move"
            title="First move"
            disabled={cursor === -1}
            onClick={() => navigate(-1)}
          >
            <StepIcon kind="first" />
          </button>
          <button
            type="button"
            data-testid="step-prev"
            aria-label="Previous move"
            title="Previous move"
            disabled={cursor === -1}
            onClick={() => navigate((c) => Math.max(-1, c - 1))}
          >
            <StepIcon kind="prev" />
          </button>
          <button
            type="button"
            className="step-primary"
            data-testid="step-next"
            aria-label="Next move"
            title="Next move"
            disabled={cursor === last}
            onClick={() => navigate((c) => Math.min(last, c + 1))}
          >
            <StepIcon kind="next" />
          </button>
          <button
            type="button"
            data-testid="step-end"
            aria-label="Last move"
            title="Last move"
            disabled={cursor === last}
            onClick={() => navigate(last)}
          >
            <StepIcon kind="last" />
          </button>
          {/* Always rendered (design-v2 §8.14); the root has nothing to replay. */}
          <button
            type="button"
            data-testid="replay-branch"
            aria-label="Replay branch"
            title="Replay branch"
            disabled={!canReplay}
            onClick={replay}
          >
            <StepIcon kind="replay" />
          </button>
          <button type="button" data-testid="step-flip" aria-label="Flip board" title="Flip board" aria-pressed={flipped} onClick={onFlip}>
            <StepIcon kind="flip" />
          </button>
          {/* The board's position on Lichess's analysis board, as the board faces (ui-ux 8.3): the FEN and the side only. */}
          <a
            href={lichessAnalysisUrl(view.fen, bottom)}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="step-analyse"
            aria-label="Analyse on Lichess"
            title="Analyse on Lichess"
          >
            <StepIcon kind="analyse" />
          </a>
        </div>

        <ol ref={listRef} data-testid="line-moves" className="move-rows">
          <MoveRows
            sans={moves.map((m) => m.san)}
            renderMove={(i, san) => (
              <button
                type="button"
                className="move-cell"
                data-testid="line-move"
                aria-label={moveLabel(i, san)}
                aria-current={i === cursor ? 'step' : undefined}
                onClick={() => navigate(i)}
              >
                {san}
              </button>
            )}
          />
        </ol>

        <MaterialRow fen={view.fen} side={bottom} />
      </aside>
    </>
  )
}
