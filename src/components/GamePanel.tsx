import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { useOpeningData } from '../data/registry'
import type { Rng } from '../drill'
import { ENGINE_LABEL, ENGINE_SOURCE_URL, botRating, createEngine, engineSupported, strengthFor, thinkingDelay } from '../game/engine'
import type { BotEngine } from '../game/engine'
import { SCORE_DEPTH, lichessUrl, oobFields, outcomeOf, replay, scoreMove, summarise, yourOobPlies } from '../game/score'
import type { GameScore, MoveScore } from '../game/score'
import { matchGame } from '../games/match'
import type { Side } from '../openings'
import type { GameRatings, GameSummary } from '../progress/progress'
import { formatEval } from '../tree/annotations'
import { formatLine, moveLabel } from '../tree/format'
import { MaterialRow } from './MaterialRow'
import { MiniBoard } from './MiniBoard'
import { MoveRows } from './MoveRows'
import { SideMark } from './SideMark'
import { Board } from './StudyBoard'
import { LAST_MOVE, SELECTED, checkLayers, destinationLayers, paintSquares } from './boardMarks'
import type { SquareLayer } from './boardMarks'

const SIDE_NAME: Record<Side, string> = { white: 'White', black: 'Black' }

type Status =
  | 'unsupported' // no Web Worker or WebAssembly here
  | 'playing'
  | 'scoring' // the game is over; the engine scores your out-of-book moves
  | 'scored'
  | 'error' // the engine failed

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
 */
export function GamePanel({ startMoves, rng, rating, engineUrl, onPlayed, onBusy, onExit }: GamePanelProps) {
  const { config, tree } = useOpeningData()
  const side = config.learner
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const yours = side === 'white' ? 'w' : 'b'
  const [moves, setMoves] = useState<string[]>(startMoves)
  const [status, setStatus] = useState<Status>(() => (engineSupported() ? 'playing' : 'unsupported'))
  const [resigned, setResigned] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [dragFrom, setDragFrom] = useState<string | null>(null) // the piece held in a drag, if one is
  const [score, setScore] = useState<GameScore | null>(null)
  const [thinking, setThinking] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const fail = (e: unknown) => {
    setErrorText(e instanceof Error ? e.message : String(e))
    setStatus('error')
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

  // The engine lives as long as the game screen does (one per game: the screen is remounted per game).
  const supported = status !== 'unsupported'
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
    setThinking(true)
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
    } finally {
      setThinking(false)
    }
  })
  useEffect(() => {
    if (status !== 'playing' || over || toMove !== opponent) return
    const timer = setTimeout(() => void botMove(), thinkingDelay(rng))
    return () => clearTimeout(timer)
  }, [status, over, toMove, opponent, fen, rng])

  const pieceAt = (square: string) => chess.get(square as Square)
  const submit = (from: string, to: string): boolean => {
    const promotes = pieceAt(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    const uci = from + to + (promotes ? 'q' : '')
    try {
      new Chess(fen).move({ from, to, promotion: promotes ? 'q' : undefined })
    } catch {
      return false
    }
    setSelected(null)
    afterMove([...moves, uci])
    return true
  }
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

  let title: string
  let sub: string
  let tone: 'ink' | 'danger' | 'success' = 'ink'
  if (status === 'unsupported') {
    title = 'No engine here'
    sub = 'This browser can’t run the engine (it needs WebAssembly). Play the position on Lichess instead.'
    tone = 'danger'
  } else if (status === 'error') {
    title = 'The engine stopped'
    sub = `Something went wrong with the engine${errorText ? ` (${errorText})` : ''}. Play the position on Lichess instead.`
    tone = 'danger'
  } else if (status === 'scoring') {
    title = 'Scoring your moves…'
    sub = 'The engine looks at your first moves past the book.'
  } else if (status === 'scored' || over) {
    title = outcome === 'win' ? 'You won' : outcome === 'draw' ? 'A draw' : resigned ? 'You resigned' : 'You lost'
    tone = outcome === 'win' ? 'success' : outcome === 'loss' ? 'danger' : 'ink'
    sub = 'Here is how your play past the book went.'
  } else if (yourMove) {
    title = moves.length === startMoves.length ? 'The book ends here' : 'Your move'
    sub = `Play on against the bot (${strength.label}). Resign whenever you like.`
  } else {
    title = `${SIDE_NAME[opponent]} thinks…`
    sub = thinking ? 'The engine is choosing a move.' : 'The bot takes a moment before each move.'
  }

  return (
    <>
      <section className="practice-area">
        <div className="practice-column">
          <div className="practice-label-row">
            <span className="practice-side">
              <SideMark side={opponent} />
              Bot · {strength.label}
            </span>
            {status === 'playing' && !over && toMove === opponent && (
              <span className="practice-thinking" data-testid="game-thinking">
                Thinking…
              </span>
            )}
          </div>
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
          <div className="practice-label-row">
            <span className="practice-side">
              <SideMark side={side} />
              You · {SIDE_NAME[side]}
            </span>
            <span className="practice-how game-licence" data-testid="game-licence">
              Engine: {ENGINE_LABEL} ·{' '}
              <a href={ENGINE_SOURCE_URL} target="_blank" rel="noreferrer">
                source
              </a>
            </span>
          </div>
        </div>
      </section>

      <aside className="practice-panel game-panel">
        <div className="practice-status">
          <div className="micro-label">Bot game · {config.name}</div>
          <h2 data-testid="game-status" className="practice-title" data-tone={tone}>
            {title}
          </h2>
          <p data-testid="game-sub" className="practice-sub">
            {sub}
          </p>
        </div>

        <div className="practice-actions game-actions">
          <button type="button" data-testid="game-resign" disabled={status !== 'playing' || over} onClick={resign}>
            Resign
          </button>
          <a className="btn-link" data-testid="game-lichess" href={lichessUrl(fen, side)} target="_blank" rel="noreferrer">
            Play this on Lichess
          </a>
          <button type="button" className="practice-skip" data-testid="game-exit" onClick={onExit}>
            {status === 'scored' || status === 'unsupported' || status === 'error' ? 'Back' : 'Leave game'}
          </button>
        </div>

        {score !== null && (
          <div className="game-score" data-testid="game-score">
            <div className="practice-counter-grid">
              <div className="practice-counter">
                <span className="practice-counter-value" data-testid="game-loss">
                  {score.avgLoss === null ? '—' : (score.avgLoss / 100).toFixed(2)}
                </span>
                <span className="practice-counter-caption">pawns lost per move</span>
              </div>
              <div className="practice-counter">
                <span className="practice-counter-value" data-testid="game-blunders">
                  {score.scored === 0 ? '—' : score.blunders}
                </span>
                <span className="practice-counter-caption">blunders</span>
              </div>
            </div>
            <p className="game-score-caption" data-testid="game-scored">
              {score.scored === 0
                ? 'No move of yours past the book to score.'
                : `Your first ${score.scored} ${score.scored === 1 ? 'move' : 'moves'} past the book, scored by the engine.`}
            </p>
            {score.worst && (
              <div className="game-worst" data-testid="game-worst">
                <MiniBoard fen={score.worst.fenBefore} size={160} orientation={side} lastMove={[score.worst.uci.slice(0, 2), score.worst.uci.slice(2, 4)]} />
                <div className="game-worst-text">
                  <strong>{moveLabel(score.worst.ply, score.worst.san)}</strong> was the costliest: {formatEval(score.worst.before)} →{' '}
                  {formatEval(score.worst.after)}.
                  {score.worst.best !== null && (
                    <>
                      {' '}
                      Better was <strong data-testid="game-better">{sanOf(score.worst.fenBefore, score.worst.best)}</strong>.
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="practice-list">
          <div className="practice-list-head">
            <span>Game</span>
          </div>
          <ol data-testid="game-line" className="move-rows" data-line={formatLine(sans)}>
            <MoveRows
              sans={sans}
              renderMove={(i, san) => (
                <span className="move-cell" data-testid="game-move" data-book={i < startMoves.length ? 'true' : undefined} aria-current={i === sans.length - 1 ? 'step' : undefined}>
                  {san}
                </span>
              )}
            />
          </ol>
        </div>

        <div className="game-material">
          <MaterialRow fen={fen} side={opponent} />
          <MaterialRow fen={fen} side={side} />
        </div>
      </aside>
    </>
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
