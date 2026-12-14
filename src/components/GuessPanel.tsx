import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { useOpeningData } from '../data/registry'
import { ignoreKey, isShortcut } from '../keys'
import { BOARD_SLIDE_MS, prefersReducedMotion } from '../motion'
import type { Side } from '../openings'
import { gameResult, gameTitle, guessMove, guessResult, guessScore, guessTurn, lastTreeNode, playOpponent, skipGuess, startGuess } from '../practice/guess'
import type { GuessState } from '../practice/guess'
import { heardMove } from '../practice/heard'
import { play } from '../sound/player'
import { DONE_AFTER_MS, WRONG_GAIN, useMoveSound, useSoundWhen } from '../sound/useMoveSound'
import { formatLine, uciToSan } from '../tree/format'
import type { MasterGame } from '../tree/types'
import { MoveArrow } from './ForkOverlay'
import { LinePanel, LineStrip } from './LinePanel'
import type { LineCell } from './LinePanel'
import { OPPONENT_MS, SHOW_MOVE_MS, WRONG_FLASH_MS } from './PracticePanel'
import { PRACTICE_ACTIONS_ID, PracticeFoot } from './PracticeFoot'
import { SessionSheet, SheetName } from './SessionSheet'
import { Board } from './StudyBoard'
import { LAST_MOVE, SELECTED, WRONG, checkLayers, destinationLayers, paintSquares } from './boardMarks'
import type { SquareLayer } from './boardMarks'
import { skipToControls } from './skipToControls'
import { usePhone, useWide } from './useWide'

const SIDE_NAME: Record<Side, string> = { white: 'White', black: 'Black' }

const ENTER_KEY = <kbd aria-hidden="true">↵</kbd>

interface GuessPanelProps {
  /** The opening's model games (1–3), and the one to play. */
  games: MasterGame[]
  index: number
  /** A game picked from the list, or Next game: it starts from the trunk's end. */
  onPick: (index: number) => void
  /** Lines · Punish · Masters. */
  toggle: ReactNode
  /** Review: Explore at this node of the tree. */
  onReview: (nodeId: string) => void
}

/** The game as the list and the header name it: "Carlsen – Nakamura · 2025". */
const nameOf = (game: MasterGame) => `${gameTitle(game)} · ${game.year}`

/**
 * Masters (ui-ux 25, ADR 0019): a master game in the opening on Practice's shell, where you guess your side's moves.
 * It opens at the trunk's end; the opponent's moves play themselves at Practice's pace; a correct guess plays and
 * gets a ✓; a wrong legal one is struck through, the master's move shown with an arrow and played after
 * SHOW_MOVE_MS; Skip plays it. No plan, replay, fork, cues, hints or Why, and nothing recorded. Remounted (via
 * `key`) per game.
 *
 * The game's moves | the players, the board and the foot | the toggle and the games. Below 1100px one column:
 * the games' picker and the toggle under the players, the moves as one row in the foot. On a phone the players'
 * names open a sheet with the toggle and the games, as Practice's line name does (ui-ux 19).
 */
export function GuessPanel({ games, index, onPick, toggle, onReview }: GuessPanelProps) {
  const { config, tree } = useOpeningData()
  const side = config.learner
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const yours = side === 'white' ? 'w' : 'b'
  const wide = useWide()
  const phone = usePhone()
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheetId = useId()
  const game = games[index] ?? games[0]
  const [state, setState] = useState<GuessState>(() => startGuess(game, side, tree.trunk.length))
  const [from] = useState(state.ply) // the trunk's end: the moves before it are known, shown muted
  const [selected, setSelected] = useState<string | null>(null)
  const [dragFrom, setDragFrom] = useState<string | null>(null) // the piece held in a drag, if one is
  const [flash, setFlash] = useState<{ square: string; seq: number } | null>(null)
  // Your last wrong guess, struck through in the foot until the opponent's next move is on the board.
  const [tried, setTried] = useState<{ ply: number; san: string } | null>(null)
  const [reduced] = useState(prefersReducedMotion)

  const turn = guessTurn(state)
  const done = turn === 'done'
  const yourMove = turn === 'you' && state.reveal === null
  const fen = state.fens[state.ply]

  // Board sound (ADR 0016, as Practice's): your correct guess knocks at once; the opponent's move and the master's
  // (after a wrong guess, or Skip) as they land; the game's end sounds "done" once, 350 ms after its last knock.
  const landMs = state.marks[state.ply - 1] === 'guessed' ? 0 : BOARD_SLIDE_MS
  useMoveSound(state.ucis.slice(0, state.ply), { landMs })
  useSoundWhen(done, 'done', { landMs, afterMs: DONE_AFTER_MS })

  // The opponent's move plays itself; after a wrong guess the master's move shows, then plays.
  useEffect(() => {
    if (turn !== 'opponent') return
    const timer = setTimeout(() => setState(playOpponent), OPPONENT_MS)
    return () => clearTimeout(timer)
  }, [turn, state.ply])
  const revealing = state.reveal !== null
  useEffect(() => {
    if (!revealing) return
    const timer = setTimeout(() => setState(skipGuess), SHOW_MOVE_MS)
    return () => clearTimeout(timer)
  }, [revealing])
  useEffect(() => {
    if (flash === null) return
    const timer = setTimeout(() => setFlash(null), WRONG_FLASH_MS)
    return () => clearTimeout(timer)
  }, [flash])

  // At the end, Enter is Next game (a button or link in focus keeps the key); before it, S is Skip while Skip can
  // be pressed (ui-ux 4.4), both through the shortcuts' key filter.
  const next = () => onPick((index + 1) % games.length)
  const nextGame = useEffectEvent(next)
  useEffect(() => {
    if (!done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || ignoreKey(e)) return
      e.preventDefault()
      nextGame()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [done])
  const onSkipKey = useEffectEvent((e: KeyboardEvent) => {
    if (done || !yourMove || !isShortcut(e, 's')) return
    e.preventDefault()
    setState(skipGuess)
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onSkipKey(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const pieceAt = (square: string) => new Chess(fen).get(square as Square)

  /** Your guess from→to (a pawn on the last rank becomes a queen); true if it was the master's move. */
  const submit = (fromSquare: string, to: string): boolean => {
    const promotes = pieceAt(fromSquare)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    const uci = fromSquare + to + (promotes ? 'q' : '')
    const { state: after, outcome } = guessMove(state, uci)
    if (outcome === 'illegal') return false
    setSelected(null)
    setState(after)
    if (outcome === 'correct') return true
    setTried({ ply: state.ply, san: uciToSan(fen, uci) })
    setFlash((f) => ({ square: to, seq: (f?.seq ?? 0) + 1 }))
    play('wrong', { gain: WRONG_GAIN })
    return false
  }
  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
    setDragFrom(null)
    if (!targetSquare || targetSquare === sourceSquare || !yourMove) return false
    return submit(sourceSquare, targetSquare)
  }
  const canDragPiece = ({ piece }: PieceHandlerArgs) => piece.pieceType.startsWith(yours)
  const onSquareClick = ({ square }: SquareHandlerArgs) => {
    if (!yourMove) return
    const isYourPiece = pieceAt(square)?.color === yours
    if (square === selected) setSelected(null)
    else if (isYourPiece) setSelected(square)
    else if (selected !== null) submit(selected, square)
  }

  // The board's layers, as Practice's (boardMarks): the last move after the trunk, the piece picked, a wrong
  // guess's flash; on your move the picked (or held) piece's legal moves; the glow under a king in check.
  const layers: SquareLayer[] = []
  const last = state.ucis[state.ply - 1]
  if (last && state.ply > from) layers.push([last.slice(0, 2), LAST_MOVE], [last.slice(2, 4), LAST_MOVE])
  if (selected) layers.push([selected, SELECTED])
  if (flash) layers.push([flash.square, WRONG])
  if (yourMove) layers.push(...destinationLayers(fen, dragFrom ?? selected))
  layers.push(...checkLayers(fen))
  const squareStyles = paintSquares(layers)

  const sans = state.sans.slice(0, state.ply)
  const cells: LineCell[] = sans.map((san, i) => {
    const mark = state.marks[i]
    return {
      san,
      mine: (i % 2 === 0 ? 'white' : 'black') === side,
      replayed: i < from || mark === 'skipped',
      accent: false,
      slipped: mark === 'missed',
      guessed: mark === 'guessed',
      cue: null,
      note: null,
    }
  })

  const score = guessScore(state)
  const outcome = done ? guessResult(score) : null
  const slip = tried !== null && !done && (state.reveal !== null || state.ply <= tried.ply + 1) ? tried : null
  const reviewAt = useMemo(() => {
    if (!done) return null
    const id = lastTreeNode(tree, state.ucis.slice(0, state.end))
    return id === null || id === 'root' ? null : id
  }, [done, tree, state.ucis, state.end])
  const status = outcome !== null ? outcome.text : state.reveal !== null ? 'Not quite' : turn === 'you' ? 'Your move' : `${SIDE_NAME[opponent]} replies…`
  const heard = turn === 'you' && state.reveal === null ? heardMove(sans, side) : ''

  const list = <GameList games={games} index={index} onPick={onPick} />
  return (
    <div className="practice-shell guess-shell" data-wide={wide || undefined} data-testid="guess-line" data-line={formatLine(sans)}>
      <a className="skip-link" href={`#${PRACTICE_ACTIONS_ID}`} onClick={skipToControls}>
        Skip to controls
      </a>
      {wide && <LinePanel cells={cells} onNote={() => {}} title="Moves" follow />}
      <section className="practice-main">
        <header className="practice-head">
          <div className="practice-head-name">
            <h2 className="practice-line-name" data-testid="guess-title">
              {phone ? (
                <SheetName open={sheetOpen} onOpen={() => setSheetOpen(true)} sheetId={sheetId}>
                  {nameOf(game)}
                </SheetName>
              ) : (
                nameOf(game)
              )}
            </h2>
          </div>
          {!wide && !phone && (
            <div className="practice-head-end">
              <GamePicker count={games.length} index={index}>
                {list}
              </GamePicker>
              {toggle}
            </div>
          )}
        </header>
        {phone && sheetOpen && (
          <SessionSheet id={sheetId} label="Session" onClose={() => setSheetOpen(false)}>
            {toggle}
            <GameList
              games={games}
              index={index}
              onPick={(i) => {
                setSheetOpen(false)
                onPick(i)
              }}
            />
          </SessionSheet>
        )}
        <div className="practice-board">
          <Board
            fen={fen}
            orientation={side}
            options={{
              id: 'guess',
              allowDragging: yourMove,
              canDragPiece,
              onPieceDrag: ({ square }) => setDragFrom(square),
              onPieceDragCancel: () => setDragFrom(null),
              onPieceDrop,
              onSquareClick,
              squareStyles,
              ...(reduced ? { showAnimations: false } : {}),
            }}
          >
            {state.reveal !== null && <MoveArrow uci={state.reveal.master} orientation={side} testId="guess-arrow" />}
          </Board>
        </div>
        <PracticeFoot
          left={
            outcome !== null ? (
              <p className="practice-outcome" data-testid="guess-outcome" data-tone={outcome.tone}>
                {outcome.tone === 'success' && (
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                    <circle cx="8" cy="8" r="8" />
                    <path d="M4.5 8.3l2.3 2.3 4.7-5" />
                  </svg>
                )}
                {outcome.text}
              </p>
            ) : slip !== null ? (
              <p className="practice-slip" data-testid="guess-slip">
                <span className="practice-slip-head">
                  <s data-testid="guess-tried">{slip.san}</s> not quite
                </span>
              </p>
            ) : !wide && cells.length > 0 ? (
              <LineStrip cells={cells} />
            ) : null
          }
        >
          {!done && (
            <button type="button" data-testid="guess-skip" disabled={!yourMove} onClick={() => setState(skipGuess)}>
              Skip
            </button>
          )}
          {done && reviewAt !== null && (
            <button type="button" data-testid="guess-review" onClick={() => onReview(reviewAt)}>
              Review
            </button>
          )}
          {done && (
            <button type="button" data-primary data-testid="guess-next" onClick={next}>
              {games.length > 1 ? 'Next game' : 'Again'} {ENTER_KEY}
            </button>
          )}
        </PracticeFoot>
      </section>
      {wide && (
        <aside className="practice-rail practice-rail--session" data-testid="guess-session" aria-label="Master games">
          {toggle}
          <h3>Games</h3>
          {list}
        </aside>
      )}
      <p className="visually-hidden" role="status" data-testid="guess-live">
        <span data-testid="guess-heard">{heard}</span>
        {heard !== '' && ' '}
        <span data-testid="guess-status">{status}</span>
      </p>
    </div>
  )
}

/** The opening's games: the players, then the year and the result muted under them; the one in hand current. A pick starts it. */
function GameList({ games, index, onPick }: { games: MasterGame[]; index: number; onPick: (index: number) => void }) {
  return (
    <ol className="session-lines guess-games" aria-label="Master games">
      {games.map((g, i) => (
        <li key={g.id} data-state={i === index ? 'now' : 'next'}>
          <span className="session-mark" data-state={i === index ? 'now' : 'next'} aria-hidden="true" />
          <button type="button" data-testid="guess-game" aria-current={i === index ? 'true' : undefined} onClick={() => onPick(i)}>
            <span className="guess-game-name">{gameTitle(g)}</span>{' '}
            <span className="guess-game-meta">
              {g.year} · {gameResult(g.result)}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/**
 * Below 1100px, the games behind a quiet text button in the header ("Game 1 of 3"), as the chapter picker opens
 * its chapters: Escape or a click outside closes it.
 */
function GamePicker({ count, index, children }: { count: number; index: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    ref.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus()
    const outside = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div className="chapter-picker guess-picker" ref={ref}>
      <button ref={button} type="button" className="chapter-toggle" data-testid="guess-picker" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="chapter-name">
          Game {index + 1} of {count}
        </span>
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </button>
      {open && <div className="chapter-list guess-list">{children}</div>}
    </div>
  )
}
