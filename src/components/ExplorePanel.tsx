import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { defaultArrowOptions } from 'react-chessboard'
import { useOpeningData } from '../data/registry'
import { prefersReducedMotion } from '../motion'
import { Chess } from 'chess.js'
import { formatPercent, lineMoves, moveLabel, playUci } from '../tree/format'
import { mistakesOf, oneTree } from '../tree/types'
import type { OpeningTree, TreeNode } from '../tree/types'
import { isMainLine, lineView, nodeAtPly, openingNameAt } from './lineView'
import { MaterialRow } from './MaterialRow'
import { MoveNote } from './MoveNote'
import { MoveRows } from './MoveRows'
import { ReplyChips } from './ReplyChips'
import { optionArrows, optionsAt } from './replyOptions'
import { StepIcon } from './StepIcon'
import { StudyBoard } from './StudyBoard'

export const REPLAY_START_DELAY_MS = 500
export const REPLAY_STEP_MS = 900
export const BOARD_ANIMATION_MS = 300
export const PUNISH_STEP_MS = 700 // a peeked mistake, then your punish

/** The replies' arrows: opaque paths (each arrow's colour carries its alpha), a little slimmer than the default. */
const ARROW_OPTIONS = { ...defaultArrowOptions, opacity: 1, arrowWidthDenominator: 6 }

/** Cursor of the parent's position (the move before the node's opponent move); null for root (no replay). */
function replayStart(node: TreeNode, lineLength: number): number | null {
  if (node.parentId === null) return null
  return lineLength - 1 - (node.learnerMove ? 2 : 1)
}


interface ExplorePanelProps {
  tree: OpeningTree
  nodeId: string
  hoveredOption: string | null // the reply chip under the pointer (or focused): its arrow is highlighted
  onHoverOption: (id: string | null) => void
  onSelect: (id: string) => void // a reply chip picks that child node
  onPractise: (leafId: string) => void // "Practise this line" at the end of a line
  onPlayOn: (moves: string[]) => void // "Play on" at the end of a line: a bot game from the line's last position
  botRating?: number // the rating that game's bot would play at now (on "Play on" as `data-bot-rating`)
}

/**
 * Remounted (via `key`) whenever the selected node changes, which resets the cursor. A branch node
 * replays on mount: the parent's position, then Black's move, then White's reply (unless reduced motion).
 * Under the board, the replies at the cursor: picking one selects that child, so its two moves replay the same way.
 */
export function ExplorePanel({ tree, nodeId, hoveredOption, onHoverOption, onSelect, onPractise, onPlayOn, botRating }: ExplorePanelProps) {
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
  // A mistake being shown from the cursor's position (the Common mistakes row): first the mistake, then your punish.
  const [peek, setPeek] = useState<{ uci: string; step: 0 | 1 } | null>(null)
  const [showMistakes, setShowMistakes] = useState(false) // the reply row swapped for the mistakes

  /**
   * Every cursor move. One that changes the chip row also drops the hovered chip: it is gone from under the
   * pointer, and no pointer event says so (the tree would keep ringing its card).
   */
  const moveCursor = (next: number) => {
    const rowOf = (c: number) => optionsAt(tree, graph, nodeId, c).node.id
    if (hoveredOption !== null && rowOf(next) !== rowOf(cursor)) onHoverOption(null)
    setPeek(null)
    setShowMistakes(false)
    setCursor(next)
  }

  // The peek's second step: your punish, after a beat (at once under reduced motion).
  const showPunish = useEffectEvent(() => setPeek((p) => (p === null ? null : { ...p, step: 1 })))
  useEffect(() => {
    if (peek === null || peek.step === 1) return
    const timer = setTimeout(showPunish, reducedMotion ? 0 : PUNISH_STEP_MS)
    return () => clearTimeout(timer)
  }, [peek, reducedMotion])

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

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    const next: Record<string, (c: number) => number> = {
      ArrowLeft: (c) => Math.max(-1, c - 1),
      ArrowRight: (c) => Math.min(last, c + 1),
      Home: () => -1,
      End: () => last,
    }
    if (Object.hasOwn(next, e.key)) navigate(next[e.key])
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
  // The note card names the opening reached at the cursor, and badges the most-played reply.
  const atCursor = nodeAtPly(tree, graph, nodeId, cursor)
  // The replies at the cursor: chips under the board, and arrows when the board shows their position.
  const at = optionsAt(tree, graph, nodeId, cursor)
  const hovered = at.options.some((o) => o.id === hoveredOption) ? hoveredOption : null
  // The mistakes at the cursor's position, shown only when the board shows that position.
  const mistakes = at.onBoard ? mistakesOf(at.node) : []
  const peeked = peek === null ? null : (mistakes.find((m) => m.uci === peek.uci) ?? null)
  const peekMoves = useMemo(() => {
    if (peeked === null) return null
    const chess = new Chess(at.node.fen)
    const mistake = playUci(chess, peeked.uci)
    const afterMistake = chess.fen()
    const punish = playUci(chess, peeked.punish.uci)
    return [...moves.slice(0, cursor + 1), { san: mistake.san, uci: peeked.uci, fen: afterMistake }, { san: punish.san, uci: peeked.punish.uci, fen: chess.fen() }]
  }, [peeked, at.node.fen, moves, cursor])
  const view =
    peekMoves !== null && peek !== null
      ? lineView(peekMoves, cursor + 1 + peek.step, evals, notes)
      : lineView(moves, cursor, evals, notes)
  const arrows = at.onBoard && peek === null ? optionArrows(at.options, hovered) : []
  const togglePeek = (uci: string) => {
    setAutoplay(false)
    setPeek((p) => (p?.uci === uci ? null : { uci, step: 0 }))
  }
  const toggleMistakes = () => {
    setAutoplay(false)
    setPeek(null)
    setShowMistakes((v) => !v)
  }
  // The board faces your side: the opponent's material row on top, yours at the bottom.
  const you = config.learner
  const opponent = you === 'white' ? 'black' : 'white'

  return (
    <>
      <section className="study">
        <StudyBoard
          fen={view.fen}
          evaluation={view.evaluation}
          orientation={you}
          options={{
            id: 'explore',
            allowDragging: false,
            squareStyles: view.squareStyles,
            showAnimations: true,
            animationDurationInMs: BOARD_ANIMATION_MS,
            arrows,
            arrowOptions: ARROW_OPTIONS,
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
          mistakes={mistakes}
          ply={at.node.ply}
          showMistakes={showMistakes}
          onToggleMistakes={toggleMistakes}
          activeUci={peek?.uci ?? null}
          onPickMistake={togglePeek}
        />
        <MoveNote
          className="note-below"
          label={view.label}
          note={view.note}
          name={peek !== null ? (at.node.opening?.name ?? config.name) : atCursor ? openingNameAt(graph, atCursor, config.name) : undefined}
          mainLine={peek === null && atCursor !== null && isMainLine(graph, atCursor)}
        />
      </section>

      <aside className="moves-panel">
        <MaterialRow fen={view.fen} side={opponent} />

        <div className="opening-block">
          <h2 data-testid="panel-opening" className="panel-opening">
            {openingName}
          </h2>
          <p className="panel-stats">
            {formatPercent(node.pathShare)} of games · {node.games.toLocaleString('en-US')} games
          </p>
        </div>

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

        <MaterialRow fen={view.fen} side={you} />
      </aside>
    </>
  )
}
