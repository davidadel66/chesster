import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { useOpeningData } from '../data/registry'
import type { Rng } from '../drill'
import { ENGINE_LABEL, ENGINE_SOURCE_URL, EngineLoadError, botRating, createEngine, engineSupported, strengthFor, thinkingDelay } from '../game/engine'
import type { BotEngine } from '../game/engine'
import { SCORE_DEPTH, lichessAnalysisUrl, lichessUrl, oobFields, outcomeOf, replay, scoreMove, summarise, yourOobPlies } from '../game/score'
import type { GameScore, MoveScore } from '../game/score'
import { gameView, scoredText } from '../game/view'
import type { GameStatus } from '../game/view'
import { matchGame } from '../games/match'
import { isShortcut } from '../keys'
import type { Side } from '../openings'
import { heardMove } from '../practice/heard'
import type { GameRatings, GameSummary } from '../progress/progress'
import { BOARD_SLIDE_MS } from '../motion'
import { END_AFTER_MS, useMoveSound, useSoundWhen } from '../sound/useMoveSound'
import { formatEval } from '../tree/annotations'
import { formatLine, moveLabel } from '../tree/format'
import { MaterialRow } from './MaterialRow'
import { MiniBoard } from './MiniBoard'
import { PracticeFoot } from './PracticeFoot'
import { SideMark } from './SideMark'
import { Board } from './StudyBoard'
import { TypedMove } from './TypedMove'
import { LAST_MOVE, SELECTED, checkLayers, destinationLayers, paintSquares } from './boardMarks'
import type { SquareLayer } from './boardMarks'
import { useWide } from './useWide'

interface GamePanelProps {
  startMoves: string[] // the line so far (standard UCI from the initial position): the game plays on from here
  rng: Rng
  /** The bot's rating: its strength is fixed from it when the game starts. */
  rating: number
  engineUrl?: string // Playwright hands in a scripted worker
  /** The finished, scored game (once). */
  onPlayed: (summary: GameSummary) => void
  /** The engine is busy with this game (playing or scoring) or no longer: the analysis queue waits meanwhile. */
  onBusy?: (busy: boolean) => void
  /** Back to where the game started from. */
  onExit: () => void
}

/**
 * A bot game from the end of a line (gamification spec "Bot games"): you play your side on the Practice board
 * against Stockfish 19 lite in a Web Worker at the bot's strength; the engine loads only here. When the game
 * ends (mate, draw or Resign) your first eight moves past the book are scored and the game is saved.
 *
 * It sits on Practice's shell (ui-ux 11): the game's moves | the bot (then the result), the board and the foot,
 * with the engine's licence under it | the material and, after the game, the score. Below 1100px one column:
 * the opponent's material in the header row, yours beside the licence, the moves as one row in the foot, the
 * score under it. The turn is announced in a hidden live region, as Practice's status.
 */
export function GamePanel({ startMoves, rng, rating, engineUrl, onPlayed, onBusy, onExit }: GamePanelProps) {
  const { config, tree } = useOpeningData()
  const wide = useWide()
  const side = config.learner
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const yours = side === 'white' ? 'w' : 'b'
  const [moves, setMoves] = useState<string[]>(startMoves)
  const [status, setStatus] = useState<GameStatus>(() => (engineSupported() ? 'playing' : 'unsupported'))
  const [resigned, setResigned] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [dragFrom, setDragFrom] = useState<string | null>(null) // the piece held in a drag, if one is
  const [typingAt, setTypingAt] = useState<number | null>(null) // the ply "/" opened the move field at (ui-ux 8.2)
  const [score, setScore] = useState<GameScore | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)
  const fail = (e: unknown) => {
    setErrorText(e instanceof Error ? e.message : String(e))
    setStatus(e instanceof EngineLoadError ? 'no-engine' : 'error')
  }
  const engineRef = useRef<BotEngine | null>(null)
  const [playedAt] = useState(Date.now) // when the game started: its id and the summary's time
  const [strength] = useState(() => strengthFor(rating)) // fixed for the game, whatever loads meanwhile

  const { fen, sans } = useMemo(() => replay(moves), [moves])
  const chess = useMemo(() => new Chess(fen), [fen])
  const toMove: Side = chess.turn() === 'w' ? 'white' : 'black'
  const outcome = outcomeOf(fen, side, resigned)
  const over = outcome !== null
  const yourMove = status === 'playing' && !over && toMove === side

  // Board sound (ADR 0016): your move knocks at once, the bot's as it lands; the game's end (mate, draw or Resign)
  // sounds once, 400 ms after its last move.
  const landMs = moves.length > 0 && moverOf(moves.length - 1) === side ? 0 : BOARD_SLIDE_MS
  useMoveSound(moves, { landMs })
  useSoundWhen(over, 'end', { landMs: resigned ? 0 : landMs, afterMs: END_AFTER_MS })

  // The engine lives as long as the game screen does (one per game: the screen is remounted per game).
  const supported = status !== 'unsupported' && status !== 'no-engine'
  useEffect(() => {
    if (!supported) return
    let disposed = false // a disposed engine's pending calls reject; that is not an error (StrictMode remounts)
    const engine = createEngine(engineUrl)
    engineRef.current = engine
    engine.setStrength(strength).catch((e: unknown) => {
      if (!disposed) fail(e)
    })
    return () => {
      disposed = true
      engine.dispose()
      engineRef.current = null
    }
  }, [supported, engineUrl, strength])

  // The analysis queue holds while the bot plays or scores (game-analysis spec), so the bot doesn't slow down.
  const busy = status === 'playing' || status === 'scoring'
  const reportBusy = useEffectEvent((b: boolean) => onBusy?.(b))
  useEffect(() => {
    if (!busy) return
    reportBusy(true)
    return () => reportBusy(false)
  }, [busy])

  // Game over: score your out-of-book moves (the engine, at SCORE_DEPTH), save the game once.
  const scoreGame = async (finalMoves: string[], finalOutcome: GameSummary['result']) => {
    const bot = botRating(strength) // the bot's rating (1300 at Skill 0); yours isn't known here
    const ratings: GameRatings = side === 'white' ? { white: null, black: bot } : { white: bot, black: null }
    const engine = engineRef.current
    const { fens, sans: finalSans } = replay(finalMoves)
    const scores: MoveScore[] = []
    try {
      for (const ply of yourOobPlies(startMoves.length, side, finalMoves.length)) {
        if (!engine) break
        const before = await engine.analyse(fens[ply], SCORE_DEPTH)
        const after = await engine.analyse(fens[ply + 1], SCORE_DEPTH)
        const scored = scoreMove({ ply, uci: finalMoves[ply], san: finalSans[ply], fenBefore: fens[ply], before: before.ev, after: after.ev, best: before.best }, side)
        if (scored) scores.push(scored)
      }
    } catch {
      // the engine went away mid-scoring: score what we have
    }
    const summary = summarise(scores)
    setScore(summary)
    const game = matchGame(
      {
        id: `bot-${playedAt}`,
        playedAt: playedAt,
        side,
        rating: null,
        ratings,
        moves: finalMoves,
        result: finalOutcome,
      },
      tree,
      'bot',
    )
    onPlayed({ ...game, ...oobFields(summary), moves: finalMoves })
    setStatus('scored')
  }

  /** A move is on the board (yours or the bot's): the game goes on, or it is over and gets scored. */
  const afterMove = (nextMoves: string[]) => {
    setMoves(nextMoves)
    const result = outcomeOf(replay(nextMoves).fen, side, false)
    if (result !== null) {
      setStatus('scoring')
      void scoreGame(nextMoves, result)
    }
  }

  const resign = () => {
    setResigned(true)
    setStatus('scoring')
    void scoreGame(moves, 'loss')
  }

  // The bot's move: after a thinking delay, from the engine (the latest state through an effect event).
  const botMove = useEffectEvent(async () => {
    const engine = engineRef.current
    if (!engine) return
    try {
      const uci = await engine.bestMove(fen)
      if (!engineRef.current) return // the screen went away meanwhile
      try {
        new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      } catch {
        throw new Error(`illegal engine move ${uci}`)
      }
      afterMove([...moves, uci])
    } catch (e) {
      if (engineRef.current === engine) fail(e) // a disposed engine's pending move rejects; that is not an error
    }
  })
  useEffect(() => {
    if (status !== 'playing' || over || toMove !== opponent) return
    const timer = setTimeout(() => void botMove(), thinkingDelay(rng))
    return () => clearTimeout(timer)
  }, [status, over, toMove, opponent, fen, rng])

  const pieceAt = (square: string) => chess.get(square as Square)
  /** Plays from→to (auto-queening a pawn on the last rank) if it is legal. */
  const submit = (from: string, to: string): boolean => {
    const promotes = pieceAt(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    return tryMove(from + to + (promotes ? 'q' : ''))
  }
  /** Plays your move (standard UCI), dropped, clicked or typed, if it is legal. */
  const tryMove = (uci: string): boolean => {
    try {
      new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    } catch {
      return false
    }
    setSelected(null)
    afterMove([...moves, uci])
    return true
  }

  // "/" opens the move field on your move (ui-ux 8.2), as in Practice; Enter plays the move as a drop does.
  const typing = yourMove && typingAt === moves.length
  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    if (!yourMove || typing || !isShortcut(e, '/')) return
    e.preventDefault() // not typed into the field it opens
    setTypingAt(moves.length)
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onShortcut(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
    setDragFrom(null)
    if (!targetSquare || targetSquare === sourceSquare || !yourMove) return false
    return submit(sourceSquare, targetSquare)
  }
  const canDragPiece = ({ piece }: PieceHandlerArgs) => yourMove && piece.pieceType.startsWith(yours)
  const onSquareClick = ({ square }: SquareHandlerArgs) => {
    if (!yourMove) return
    const isYourPiece = pieceAt(square)?.color === yours
    if (square === selected) setSelected(null)
    else if (isYourPiece) setSelected(square)
    else if (selected !== null) submit(selected, square)
  }

  // The last move (once the game has one), the piece picked, its legal moves on your move, a king in check.
  const layers: SquareLayer[] = []
  const last = moves.at(-1)
  if (last && moves.length > startMoves.length) layers.push([last.slice(0, 2), LAST_MOVE], [last.slice(2, 4), LAST_MOVE])
  if (selected) layers.push([selected, SELECTED])
  if (yourMove) layers.push(...destinationLayers(fen, dragFrom ?? selected))
  layers.push(...checkLayers(fen))
  const squareStyles = paintSquares(layers)

  const view = gameView({ status, outcome, resigned, toMove, side, atBookEnd: moves.length === startMoves.length })
  const thinkingNow = status === 'playing' && !over && toMove === opponent
  const book = startMoves.length
  const lichess = (
    <a data-testid="game-lichess" data-primary={view.message !== null || undefined} href={lichessUrl(fen, side)} target="_blank" rel="noreferrer">
      Play this on Lichess
    </a>
  )
  const scoreView = score !== null && <GameScoreView score={score} side={side} />
  // The foot's left slot; the move field, when open, goes before it.
  const footLeft =
    view.message !== null ? (
      <p className="game-message" data-testid="game-sub" data-tone={view.message.tone} title={errorText ?? undefined}>
        {view.message.text}
      </p>
    ) : score !== null ? (
      <p className="game-scored" data-testid="game-scored">
        {scoredText(score.scored)}
      </p>
    ) : !wide && sans.length > 0 ? (
      <GameStrip sans={sans} book={book} side={side} />
    ) : null
  // The bot's last move, for screen readers (ui-ux 3.6): "Black played 12…Nf6." until you answer it.
  const heard = moves.length > book ? heardMove(sans, side) : ''
  return (
    <div className="practice-shell game-shell" data-wide={wide || undefined} data-testid="game-line" data-line={formatLine(sans)}>
      {wide && <GameMoves sans={sans} book={book} side={side} />}
      <section className="practice-main">
        <header className="practice-head game-head">
          <div className="practice-head-name">
            {view.result !== null ? (
              <h2 className="practice-line-name game-result" data-testid="game-status" data-tone={view.result.tone}>
                {view.result.text}
              </h2>
            ) : (
              <>
                <h2 className="practice-line-name game-opponent" data-testid="game-opponent">
                  <SideMark side={opponent} />
                  Bot · {strength.label}
                </h2>
                {thinkingNow && (
                  <small className="practice-line-again" data-testid="game-thinking">
                    Thinking…
                  </small>
                )}
              </>
            )}
          </div>
          {!wide && (
            <div className="practice-head-end">
              <MaterialRow fen={fen} side={opponent} />
            </div>
          )}
        </header>
        <div className="practice-board">
          <Board
            fen={fen}
            orientation={side}
            options={{
              id: 'game',
              allowDragging: yourMove,
              canDragPiece,
              onPieceDrag: ({ square }) => setDragFrom(square),
              onPieceDragCancel: () => setDragFrom(null),
              onPieceDrop,
              onSquareClick,
              squareStyles,
            }}
          />
        </div>
        <PracticeFoot
          left={
            typing ? (
              <>
                <TypedMove
                  fen={fen}
                  onMove={(uci) => {
                    setTypingAt(null)
                    tryMove(uci)
                  }}
                  onClose={() => setTypingAt(null)}
                />
                {footLeft}
              </>
            ) : (
              footLeft
            )
          }
          after={
            <>
              {!wide && <MaterialRow fen={fen} side={side} />}
              <p className="game-licence" data-testid="game-licence">
                Engine: {ENGINE_LABEL} ·{' '}
                <a href={ENGINE_SOURCE_URL} target="_blank" rel="noreferrer">
                  source
                </a>
              </p>
            </>
          }
        >
          {view.canResign && (
            <button type="button" data-testid="game-resign" onClick={resign}>
              Resign
            </button>
          )}
          {lichess}
          {/* After the game, its last position on Lichess's analysis board (ui-ux 8.3). */}
          {over && (
            <a href={lichessAnalysisUrl(fen, side)} target="_blank" rel="noopener noreferrer" data-testid="game-analyse">
              Analyse
            </a>
          )}
          <button type="button" data-testid="game-exit" data-primary={view.exit === 'Back' && view.message === null ? true : undefined} onClick={onExit}>
            {view.exit}
          </button>
        </PracticeFoot>
        {!wide && scoreView}
      </section>
      {wide && (
        <aside className="practice-rail practice-rail--session game-side" aria-label="Material and score">
          <MaterialRow fen={fen} side={opponent} />
          {scoreView}
          <MaterialRow fen={fen} side={side} />
        </aside>
      )}
      <p className="visually-hidden" role="status" data-testid="game-live">
        <span data-testid="game-heard">{heard}</span>
        {heard !== '' && ' '}
        <span data-testid="game-turn">{view.live}</span>
      </p>
    </div>
  )
}

/** The mover of the move at line index `i` (White's are the even ones). */
const moverOf = (i: number): Side => (i % 2 === 0 ? 'white' : 'black')

/**
 * The game's moves at the left (≥ 1100px), as This line shows a line: numbered rows, the book's muted, the
 * game's in ink with yours strong, the last one current. It scrolls, the last move kept in view.
 */
function GameMoves({ sans, book, side }: { sans: string[]; book: number; side: Side }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = el.scrollHeight
  }, [sans.length])
  const cell = (i: number) =>
    i < sans.length ? (
      <span
        className="line-move"
        data-testid="game-move"
        data-mine={moverOf(i) === side || undefined}
        data-book={i < book ? 'true' : undefined}
        aria-current={i === sans.length - 1 ? 'step' : undefined}
      >
        {sans[i]}
      </span>
    ) : (
      <span />
    )
  return (
    <aside className="practice-rail practice-rail--line game-moves" data-testid="game-moves" aria-labelledby="game-moves-h">
      <h3 id="game-moves-h">Game</h3>
      <ol ref={list} className="line-rows">
        {Array.from({ length: Math.ceil(sans.length / 2) }, (_, k) => (
          <li key={k} className="line-row">
            <span className="line-no">{k + 1}</span>
            {cell(2 * k)}
            {cell(2 * k + 1)}
          </li>
        ))}
      </ol>
    </aside>
  )
}

/** Below 1100px: the game's moves as one row in the foot, scrolled to the last. */
function GameStrip({ sans, book, side }: { sans: string[]; book: number; side: Side }) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = row.current
    if (el) el.scrollLeft = el.scrollWidth
  }, [sans.length])
  return (
    // It scrolls sideways, so it takes focus and the arrow keys can scroll it (axe: scrollable-region-focusable).
    <div ref={row} className="line-strip game-strip" data-testid="game-strip" role="group" aria-label="Moves" tabIndex={0}>
      {sans.map((san, i) => (
        <span key={i} data-mine={moverOf(i) === side || undefined} data-book={i < book || undefined}>
          {i % 2 === 0 ? `${i / 2 + 1}.` : ''}
          {san}
        </span>
      ))}
    </div>
  )
}

/**
 * The score of your play past the book: pawns lost per move and blunders (labels above), then the costliest
 * move on a small board with what it cost and the engine's better move.
 */
function GameScoreView({ score, side }: { score: GameScore; side: Side }) {
  const { worst } = score
  return (
    <div className="game-score" data-testid="game-score">
      <dl className="game-numbers">
        <div>
          <dt>Pawns lost per move</dt>
          <dd className="num" data-testid="game-loss">
            {score.avgLoss === null ? '–' : (score.avgLoss / 100).toFixed(2)}
          </dd>
        </div>
        <div>
          <dt>Blunders</dt>
          <dd className="num" data-testid="game-blunders">
            {score.scored === 0 ? '–' : score.blunders}
          </dd>
        </div>
      </dl>
      {worst && (
        <figure className="game-worst" data-testid="game-worst">
          <div className="game-worst-board">
            <MiniBoard fen={worst.fenBefore} orientation={side} lastMove={[worst.uci.slice(0, 2), worst.uci.slice(2, 4)]} />
          </div>
          <figcaption>
            <strong>{moveLabel(worst.ply, worst.san)}</strong> was the costliest: {formatEval(worst.before)} → {formatEval(worst.after)}.
            {worst.best !== null && (
              <>
                {' '}
                Better was <strong data-testid="game-better">{sanOf(worst.fenBefore, worst.best)}</strong>.
              </>
            )}
          </figcaption>
        </figure>
      )}
    </div>
  )
}

/** SAN of a standard-UCI move from `fen`; the UCI itself if it can't be played. */
function sanOf(fen: string, uci: string): string {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
  } catch {
    return uci
  }
}
