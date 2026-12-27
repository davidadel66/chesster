import { cloneElement, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { Chessboard, defaultArrowOptions } from 'react-chessboard'
import type { Arrow, ChessboardOptions, PieceRenderObject, SquareHandlerArgs } from 'react-chessboard'
import { cssToken } from '../cssToken'
import type { Side } from '../openings'
import { usePieces } from '../pieces/pieceSets'
import type { Evaluation } from '../tree/types'
import type { BoardArrow, BoardSquareMark, MarkTone } from '../tutor/tools'
import { EvalBar } from './EvalBar'
import { markArrowColours, markColour, paintSquares, ringLayers, toggleRing } from './boardMarks'
import type { Rings, SquareLayer } from './boardMarks'
import { useMediaQuery } from './useMediaQuery'

const DARK_SCHEME = '(prefers-color-scheme: dark)'

type ArrowOptions = NonNullable<ChessboardOptions['arrowOptions']>

/** Board options; the position and the orientation are props of their own. The arrow options the board doesn't set. */
type BoardOptions = Omit<ChessboardOptions, 'position' | 'boardOrientation' | 'arrowOptions'> & { arrowOptions?: Partial<ArrowOptions> }

/** Ephemeral semantic board highlights drawn by the Voice Coach while explaining. */
export interface CoachMarks {
  arrows: BoardArrow[]
  squares: BoardSquareMark[]
}

interface StudyBoardProps {
  fen: string
  evaluation: Evaluation | undefined
  orientation: Side // the side at the bottom of the board and the eval bar
  options: BoardOptions
  coachMarks?: CoachMarks | null
  children?: ReactNode
}

// Coordinates per design-v2 inventory §1.8: 600 11px, 3–4px insets (react-chessboard merges these over its defaults).
const ALPHA_NOTATION: CSSProperties = { fontSize: 11, fontWeight: 600, bottom: 3, right: 4, pointerEvents: 'none' }
const NUMERIC_NOTATION: CSSProperties = { fontSize: 11, fontWeight: 600, top: 3, left: 4, pointerEvents: 'none' }
// Their colours: dark on both squares, at least 4.5:1 (react-chessboard's own are each square's colour, 2.3:1).
const ON_LIGHT_NOTATION: CSSProperties = { color: 'var(--coord-on-light)' }
const ON_DARK_NOTATION: CSSProperties = { color: 'var(--coord-on-dark)' }
// The squares from the tokens, so a board preset (<html data-board>, App.css) recolours them; react-chessboard's
// own defaults are wood literals.
const LIGHT_SQUARE: CSSProperties = { backgroundColor: 'var(--square-light)' }
const DARK_SQUARE: CSSProperties = { backgroundColor: 'var(--square-dark)' }

/**
 * Every arrow, the replies' (Explore) and yours: opaque paths, each arrow's colour carrying its alpha, a little slimmer
 * than react-chessboard's. Your arrows' colours (by the key held) are the `--mark-*` tokens, read as the board renders.
 */
const ARROWS: Omit<ArrowOptions, 'colors'> = { ...defaultArrowOptions, opacity: 1, arrowWidthDenominator: 6 }

const NO_RINGS: Rings = {}

let cachedMarkColors: { key: string; colors: ReturnType<typeof markArrowColours> } | null = null

/** Reads the `--mark-*` tokens at most once per `(dark, boardPreset)` across all mounted boards. */
function readMarkArrowColours(dark: boolean, boardPreset: string) {
  const key = `${dark ? 'd' : 'l'}:${boardPreset}`
  if (cachedMarkColors !== null && cachedMarkColors.key === key) return cachedMarkColors.colors
  const colors = markArrowColours()
  if (typeof document !== 'undefined') cachedMarkColors = { key, colors }
  return colors
}

const COACH_ARROW_FALLBACK: Record<MarkTone, string> = {
  accent: 'rgba(29, 78, 216, 0.82)',
  good: 'rgba(22, 101, 52, 0.82)',
  danger: 'rgba(185, 28, 28, 0.84)',
  warn: 'rgba(180, 83, 9, 0.84)',
}

let cachedCoachColors: { key: string; colors: Record<MarkTone, string> } | null = null

/** Reads the `--coach-mark-*` tokens at most once per `(dark, boardPreset)` for SVG coach arrows. */
function readCoachArrowColours(dark: boolean, boardPreset: string): Record<MarkTone, string> {
  const key = `${dark ? 'd' : 'l'}:${boardPreset}`
  if (cachedCoachColors !== null && cachedCoachColors.key === key) return cachedCoachColors.colors
  const read = (tone: MarkTone) => cssToken(`--coach-mark-${tone}`).trim() || COACH_ARROW_FALLBACK[tone]
  const colors: Record<MarkTone, string> = {
    accent: read('accent'),
    good: read('good'),
    danger: read('danger'),
    warn: read('warn'),
  }
  if (typeof document !== 'undefined') cachedCoachColors = { key, colors }
  return colors
}

const coachSquareLayer = (square: string, tone: MarkTone): SquareLayer => [
  square,
  {
    backgroundImage: [
      `radial-gradient(circle closest-side, transparent 0 78%, var(--coach-mark-${tone}) 82% 94%, transparent 98%)`,
      `radial-gradient(circle at 50% 50%, var(--coach-tint-${tone}) 0 54%, var(--coach-glow-${tone}) 100%)`,
    ].join(', '),
    boxShadow: `inset 0 0 0 2.5px var(--coach-mark-${tone}), inset 0 0 12px var(--coach-glow-${tone})`,
  },
]

const PIECE_NAMES: Record<string, string> = { P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }

const named = new WeakMap<PieceRenderObject, PieceRenderObject>()

/**
 * The chosen set's pieces (ui-ux 26), each named ("White knight"): react-chessboard wraps every piece in a draggable
 * role="button" with no name of its own, so the piece's picture gives it one (axe: aria-command-name). An inline
 * SVG (cburnett) becomes role="img" with a label; a downloaded set's `<img>` takes the name as its alt text. Made
 * once per set, so the board's options keep their identity.
 */
function namedPieces(pieces: PieceRenderObject): PieceRenderObject {
  let out = named.get(pieces)
  if (out === undefined) {
    out = Object.fromEntries(
      Object.entries(pieces).map(([code, render]) => {
        const name = `${code[0] === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[code[1]]}`
        return [
          code,
          (props?: Parameters<typeof render>[0]) => {
            const picture = render(props)
            return cloneElement(picture, picture.type === 'img' ? { alt: name } : { role: 'img', 'aria-label': name })
          },
        ]
      }),
    )
    named.set(pieces, out)
  }
  return out
}

interface BoardProps {
  fen: string
  orientation?: Side // the side at the bottom (coordinates follow it); White when absent (the landing)
  options: BoardOptions
  /** Ephemeral semantic arrows & square highlights drawn by the Voice Coach. */
  coachMarks?: CoachMarks | null
  /** A board that only shows a position (a game's boards, a blunder pair, the landing's): no focus, no pointer. */
  inert?: boolean
  children?: ReactNode
}

/** A piece as react-chessboard renders it: a dnd-kit draggable, `aria-disabled` when it can't be dragged. */
const PIECE = '[aria-roledescription="draggable"]'

/**
 * Keeps only the pieces that can be dragged in the Tab order. dnd-kit gives every piece `tabIndex` 0 and passes no
 * attributes through, so each piece that can't move (the opponent's, every piece on a board you can't move on) is
 * set to -1 here, and back to 0 once it can. A MutationObserver follows the pieces react-chessboard mounts and
 * the `aria-disabled` it flips, renders of Board or not; React never writes the attribute again while its own value
 * (0) is unchanged. Your pieces stay stops: they are the keyboard's way to move.
 */
function usePieceTabStops() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const wrapper = ref.current
    if (wrapper === null) return
    const sync = () => {
      for (const piece of wrapper.querySelectorAll<HTMLElement>(PIECE)) {
        const stop = piece.getAttribute('aria-disabled') === 'true' ? -1 : 0
        if (piece.tabIndex !== stop) piece.tabIndex = stop
      }
    }
    sync()
    const watch = new MutationObserver(sync)
    watch.observe(wrapper, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-disabled'] })
    return () => watch.disconnect()
  }, [])
  return ref
}

type SquareMouse = (args: SquareHandlerArgs, e: MouseEvent) => void

/**
 * Your rings (ui-ux 8.7): a right-click on a square (the right button down and up on it) toggles a ring in the
 * colour of the key held; a right-drag is an arrow instead (react-chessboard's). They go with the position they were
 * drawn on: a new position clears them, so a step back to it shows none, as the arrows don't come back either; and
 * a left click clears them, as it clears the arrows. Read from the mouse buttons rather than `onSquareRightClick`: on
 * a Mac the context menu event comes as the button goes down, so every right-drag would ring its first square too.
 */
function useRings(fen: string, enabled: boolean, clearOnClick: boolean, down?: SquareMouse, up?: SquareMouse) {
  const [drawn, setDrawn] = useState<{ fen: string; rings: Rings }>({ fen, rings: NO_RINGS })
  // A new position: the rings drawn on the last one go (set while rendering, so they never show here).
  if (drawn.fen !== fen && drawn.rings !== NO_RINGS) setDrawn({ fen, rings: NO_RINGS })
  const from = useRef<string | null>(null) // where the right button went down
  const rings = enabled && drawn.fen === fen ? drawn.rings : NO_RINGS
  const onSquareMouseDown: SquareMouse = (args, e) => {
    from.current = e.button === 2 ? args.square : null
    if (e.button === 0 && clearOnClick && rings !== NO_RINGS) setDrawn({ fen, rings: NO_RINGS })
    down?.(args, e)
  }
  const onSquareMouseUp: SquareMouse = (args, e) => {
    if (enabled && e.button === 2 && from.current === args.square) setDrawn({ fen, rings: toggleRing(rings, args.square, markColour(e)) })
    if (e.button === 2) from.current = null
    up?.(args, e)
  }
  return { rings, onSquareMouseDown, onSquareMouseUp }
}

/** The big board on its own (Practice has no eval bar); the only place a `Chessboard` is rendered. */
export function Board({ fen, orientation = 'white', options, coachMarks = null, inert = false, children }: BoardProps) {
  const ref = usePieceTabStops()
  const pieces = namedPieces(usePieces())
  const dark = useMediaQuery(DARK_SCHEME)
  const boardPreset = typeof document === 'undefined' ? '' : (document.documentElement.dataset.board ?? '')
  // Your marks: rings by right-click, arrows by right-drag, on every board you can point at (not the inert ones).
  const marks = !inert && options.allowDrawingArrows !== false
  const baseArrows = useMemo<ArrowOptions>(
    () => ({ ...ARROWS, colors: marks ? readMarkArrowColours(dark, boardPreset) : defaultArrowOptions.colors }),
    [marks, dark, boardPreset],
  )
  const arrowOptions = options.arrowOptions === undefined ? baseArrows : { ...baseArrows, ...options.arrowOptions }
  const { rings, onSquareMouseDown, onSquareMouseUp } = useRings(fen, marks, options.clearArrowsOnClick !== false, options.onSquareMouseDown, options.onSquareMouseUp)
  const hasCoachSquares = coachMarks !== null && coachMarks.squares.length > 0
  const squareStyles =
    rings === NO_RINGS && !hasCoachSquares
      ? options.squareStyles
      : paintSquares([
          ...Object.entries(options.squareStyles ?? {}),
          ...(hasCoachSquares ? coachMarks.squares.map((s) => coachSquareLayer(s.square, s.tone)) : []),
          ...ringLayers(rings),
        ])
  const hasCoachArrows = coachMarks !== null && coachMarks.arrows.length > 0
  const arrows: Arrow[] | undefined = useMemo(() => {
    if (!hasCoachArrows) return options.arrows
    const palette = readCoachArrowColours(dark, boardPreset)
    const mapped: Arrow[] = coachMarks.arrows.map((a) => ({
      startSquare: a.from,
      endSquare: a.to,
      color: palette[a.tone],
    }))
    return [...(options.arrows ?? []), ...mapped]
  }, [hasCoachArrows, coachMarks, options.arrows, dark, boardPreset])
  const hasCoachMarks = hasCoachArrows || hasCoachSquares
  return (
    <div className="board-wrapper" ref={ref} data-coach-marks={hasCoachMarks ? 'true' : undefined} inert={inert || undefined}>
      <Chessboard
        options={{
          alphaNotationStyle: ALPHA_NOTATION,
          numericNotationStyle: NUMERIC_NOTATION,
          lightSquareNotationStyle: ON_LIGHT_NOTATION,
          darkSquareNotationStyle: ON_DARK_NOTATION,
          lightSquareStyle: LIGHT_SQUARE,
          darkSquareStyle: DARK_SQUARE,
          pieces,
          ...options,
          ...(arrows !== undefined ? { arrows } : {}),
          squareStyles,
          arrowOptions,
          onSquareMouseDown,
          onSquareMouseUp,
          boardOrientation: orientation,
          position: fen,
        }}
      />
      {children}
    </div>
  )
}

/** The eval bar plus the big board, both with `orientation` at the bottom (coordinates follow the board). */
export function StudyBoard({ fen, evaluation, orientation, options, coachMarks, children }: StudyBoardProps) {
  return (
    <div className="board-area">
      <EvalBar evaluation={evaluation} orientation={orientation} />
      <Board fen={fen} orientation={orientation} options={options} coachMarks={coachMarks}>
        {children}
      </Board>
    </div>
  )
}
