import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Chess } from 'chess.js'
import type { Square } from 'chess.js'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { useOpeningData } from '../data/registry'
import { expectedMove, submitMove } from '../drill'
import type { DrillState, Rng } from '../drill'
import { prefersReducedMotion } from '../motion'
import type { Side } from '../openings'
import { consequence } from '../practice/consequence'
import { parseCue } from '../practice/cue'
import { lineFork } from '../practice/fork'
import { cleanReview, ladder, press } from '../practice/hint'
import { practiceName } from '../practice/names'
import { planScore } from '../practice/plan'
import type { PlanEnd } from '../practice/plan'
import { playItself, replayEnd, takeOver, whoPlays } from '../practice/ply'
import { NEW_PER_SESSION, accuracy } from '../practice/session'
import type { PracticeSession } from '../practice/session'
import { moveKey, positionKey } from '../tree/annotations'
import { formatLine, formatPercent, playUci, replayUcis } from '../tree/format'
import { oneTree } from '../tree/types'
import type { Evaluation } from '../tree/types'
import { ForkOverlay } from './ForkOverlay'
import { MoveRows } from './MoveRows'
import { PlanDots } from './PlanDots'
import { Board } from './StudyBoard'

/** design-v2 §4.3 / inventory §1.10 timings. */
export const OPPONENT_MS = 550
export const WRONG_FLASH_MS = 650
export const SHOW_MOVE_MS = 700
export const NEXT_LINE_MS = 2200
/** The replay (practice-fork spec "4. Replay timing"): its first ply, each ply after it, and a piece's slide. */
export const REPLAY_START_MS = 500
export const REPLAY_PLY_MS = 260
export const REPLAY_ANIMATION_MS = 180
/** The pause before the fork reply, the earlier line's reply showing. */
export const FORK_PAUSE_MS = 1000

/** Punish drills replay nothing: none of their moves plays itself (ADR 0011). */
const NONE_SETTLED: string[] = []

// Board overlays (tokens in App.css): last move < selected < wrong flash; rings on hint squares.
const LAST_MOVE: CSSProperties = { background: 'var(--last-move)' }
const SELECTED: CSSProperties = { background: 'var(--select)' }
const WRONG: CSSProperties = { background: 'var(--wrong)' }
const RING: CSSProperties = { boxShadow: 'inset 0 0 0 4px var(--hint-ring)' }

const SIDE_NAME: Record<Side, string> = { white: 'White', black: 'Black' }

/** The line just completed: its leaf and how many slips it took (the session has already cleared it). */
export interface CompletedLine {
  leafId: string
  slips: number
}

/** What Practice drills: whole lines, or the punishes of the tree's mistakes (gamification "Deviation drills"). */
export type PracticeKind = 'lines' | 'punish'

interface PracticePanelProps {
  /** Lines or Punish; the toggle in the panel switches, which starts a fresh session. */
  kind: PracticeKind
  onKindChange: (kind: PracticeKind) => void
  drill: DrillState
  session: PracticeSession
  /**
   * Why no line is in hand or to come, if so: the plan has ended ('more': "Keep going") or the session has
   * stopped at its New allowance or caught up. Lines get it from `planEnd`, Punish from its last pick.
   */
  stop: PlanEnd | null
  /** How many of the opening's moves are due (progress spec "Panel changes"). */
  dueToday: number
  completed: CompletedLine | null
  rng: Rng
  onDrill: (next: DrillState) => void
  onSlip: () => void
  onSkip: () => void
  onNextLine: () => void
  /** "Keep going": the plan is done and more is due; the next lines are planned. */
  onKeepGoing: () => void
  /** "Learn 10 more": the session's New allowance is used up; it grows by 10 and a line follows. */
  onLearnMore: () => void
  /** "Review anyway": the session is caught up, but you go on by weight. */
  onReviewAnyway: () => void
  /** "Review this line": Explore on the completed line. */
  onReviewLine: () => void
  /** One review of your move `key` once it's played: clean, or a slip (progress spec "What counts as a review"). */
  onReview: (key: string, clean: boolean) => void
  /** Whether your move `key` is New in the record: its idea cue then shows by itself (practice-fork spec §6). */
  isNew: (key: string) => boolean
  /** "Play on" at the end of a line: a bot game from this position (gamification "Bot games"). */
  onPlayOn: () => void
}

/** The last legal wrong attempt at a ply: its SAN and the position after it (for the slip line's consequence). */
interface Tried {
  ply: number
  san: string
  fenAfter: string
}

/** SAN and the position after `uci` on `fen`, or null if it's illegal. */
function tryMove(fen: string, uci: string): { san: string; fenAfter: string } | null {
  try {
    const chess = new Chess(fen)
    const { san } = playUci(chess, uci)
    return { san, fenAfter: chess.fen() }
  } catch {
    return null
  }
}

/**
 * Focused Practice (design-v2 §4.3): the board area and the 340px panel, rendered as the page body's two
 * grid children. Remounted (via `key`) for every new line, and when the session stops (its New allowance used
 * up, or caught up), which resets the selection, rings and flags. Stopped, the board rests at the start and
 * nothing plays on it.
 */
export function PracticePanel({
  kind,
  onKindChange,
  drill,
  session,
  stop,
  dueToday,
  completed,
  rng,
  onDrill,
  onSlip,
  onSkip,
  onNextLine,
  onKeepGoing,
  onLearnMore,
  onReviewAnyway,
  onReviewLine,
  onReview,
  isNew,
  onPlayOn,
}: PracticePanelProps) {
  const { config, tree, evals, notes } = useOpeningData()
  const graph = useMemo(() => oneTree(tree), [tree])
  const side = config.learner // you; the opponent plays the other side
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const yours = side === 'white' ? 'w' : 'b' // chess.js colour and react-chessboard pieceType prefix
  const [selected, setSelected] = useState<string | null>(null)
  const [flash, setFlash] = useState<{ square: string; seq: number } | null>(null)
  const [pressed, setPressed] = useState({ ply: 0, asked: 0 }) // the rungs Hint presses asked for at a ply
  const [wrongPly, setWrongPly] = useState<number | null>(null) // the ply of a wrong attempt
  const [tried, setTried] = useState<Tried | null>(null)

  const [reduced] = useState(prefersReducedMotion)
  // Your moves played by hand on this line, and the ply the last one was played at.
  const [hand, setHand] = useState({ played: 0, clean: 0, at: -1 })

  const stopped = stop !== null
  const settled = kind === 'lines' ? session.settled : NONE_SETTLED
  const who = stopped ? null : whoPlays(drill, settled)
  // This line's fork and where its replay ends, as they were when the line started (the panel is mounted once
  // per line): the replay goes no further than the fork.
  const [fork] = useState(() =>
    stopped || kind !== 'lines' || session.current === null ? null : lineFork(tree, session.played, session.current.leafId),
  )
  const [replayTo] = useState(() => (stopped ? 0 : Math.min(replayEnd(drill, settled), fork?.ply ?? Infinity)))
  // The end of a plan that had lines ("Session done"), as against a session with nothing to start on.
  const sessionDone = stopped && kind === 'lines' && session.plan.length > 0
  const ply = drill.moves.length
  const yourMove = who === 'you'
  const playsItself = who === 'self'
  const replaying = playsItself && ply < replayTo
  // The fork: a pause before its reply when every ply so far played itself; shown from then until your next
  // move by hand, or the end of the line.
  const forkPause = fork !== null && playsItself && ply === fork.ply && hand.played === 0
  const forkShown = fork !== null && !stopped && drill.status !== 'complete' && ply >= fork.ply && hand.at <= fork.ply
  const skippable = replaying || forkPause
  const opponentToMove = playsItself && drill.status === 'opponent-to-move'
  const expected = expectedMove(drill)
  const wrong = yourMove && (drill.lastResult === 'wrong' || drill.lastResult === 'illegal')

  /** The line's result counts moves, not presses: the first wrong attempt or Hint press at a move is its slip. */
  const attemptedWrong = wrongPly === ply

  // The hint ladder at the move you're on: its idea cue (lines only; a move without one starts at the piece),
  // showing by itself when the move is New or after a wrong attempt.
  const yourKey = yourMove && expected !== null ? moveKey(drill.fen, expected) : null
  const cueText = kind === 'lines' && yourKey !== null && notes.cues && Object.hasOwn(notes.cues, yourKey) ? notes.cues[yourKey] : null
  const newMove = yourKey !== null && isNew(yourKey)
  const presses = pressed.ply === ply ? pressed.asked : 0
  const rungs = ladder({ cue: cueText !== null, isNew: newMove, wrong: attemptedWrong }, presses)
  const moveShown = rungs.shown.includes('move')
  const cue = cueText !== null && rungs.shown.includes('idea') ? parseCue(cueText) : null
  const slipOnce = () => {
    if (!attemptedWrong && presses === 0) onSlip()
  }

  // Timers call the latest props through effect events; a newer drill state cancels a pending one.
  // A ply that plays itself (the opponent's, or yours when settled) is no review.
  const selfDelay = replaying ? (ply === 0 ? REPLAY_START_MS : REPLAY_PLY_MS) : forkPause ? FORK_PAUSE_MS : OPPONENT_MS
  const selfPlay = useEffectEvent(() => onDrill(playItself(drill, rng)))
  useEffect(() => {
    if (!playsItself) return
    const timer = setTimeout(selfPlay, selfDelay)
    return () => clearTimeout(timer)
  }, [drill, playsItself, selfDelay])

  // Skip the replay: Space, Enter, → or a click on the board goes to the first ply that waits for you.
  const skipReplay = useEffectEvent(() => onDrill(takeOver(drill, settled, rng)))
  useEffect(() => {
    if (!skippable) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'ArrowRight') return
      if (e.target instanceof Element && e.target.closest('button, a, input, select, textarea')) return
      e.preventDefault()
      skipReplay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [skippable])

  const playMoveRung = useEffectEvent(() => {
    if (expected === null) return
    setSelected(null)
    onDrill(submitMove(drill, expected))
    onReview(moveKey(drill.fen, expected), false) // the move rung is a slip
    setHand((h) => ({ ...h, played: h.played + 1, at: ply }))
  })
  useEffect(() => {
    if (!moveShown || !yourMove) return
    const timer = setTimeout(playMoveRung, SHOW_MOVE_MS)
    return () => clearTimeout(timer)
  }, [moveShown, ply, yourMove])

  const nextLine = useEffectEvent(() => onNextLine())
  useEffect(() => {
    if (drill.status !== 'complete' || stopped) return // after the plan's last line nothing follows by itself
    const timer = setTimeout(nextLine, NEXT_LINE_MS)
    return () => clearTimeout(timer)
  }, [drill.status, stopped])

  useEffect(() => {
    if (flash === null) return
    const timer = setTimeout(() => setFlash(null), WRONG_FLASH_MS)
    return () => clearTimeout(timer)
  }, [flash])

  const pieceAt = (square: string) => new Chess(drill.fen).get(square as Square)

  /** Submits from→to (auto-queening a pawn on the last rank); true if it was the book move. */
  const submit = (from: string, to: string): boolean => {
    const promotes = pieceAt(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    const uci = from + to + (promotes ? 'q' : '')
    const next = submitMove(drill, uci)
    onDrill(next)
    if (next.lastResult === 'correct') {
      setSelected(null)
      // Exactly one review per move, once it's played.
      const clean = cleanReview(attemptedWrong, presses)
      onReview(moveKey(drill.fen, uci), clean)
      setHand((h) => ({ played: h.played + 1, clean: h.clean + (clean ? 1 : 0), at: ply }))
      return true
    }
    // Wrong or illegal: flash the target, keep the selection, count one slip for this move.
    setFlash((f) => ({ square: to, seq: (f?.seq ?? 0) + 1 }))
    slipOnce()
    setWrongPly(ply)
    const attempt = next.lastResult === 'wrong' ? tryMove(drill.fen, uci) : null
    setTried(attempt ? { ply, ...attempt } : null)
    return false
  }

  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
    // A drop back on the source square (jittery click / drag-back) is not a move.
    if (!targetSquare || targetSquare === sourceSquare || !yourMove) return false
    return submit(sourceSquare, targetSquare)
  }

  // Only your pieces can be dragged: an opponent piece doesn't move at all, so it's never a slip.
  const canDragPiece = ({ piece }: PieceHandlerArgs) => piece.pieceType.startsWith(yours)

  // Click-to-move. Wired to onSquareClick only: a click on a piece bubbles to its square, so also
  // wiring onPieceClick would run this twice per click. Only your pieces can be selected; an opponent
  // piece is only ever a target (a capture).
  const onSquareClick = ({ square }: SquareHandlerArgs) => {
    if (skippable) return onDrill(takeOver(drill, settled, rng))
    if (!yourMove) return
    const isYourPiece = pieceAt(square)?.color === yours
    if (square === selected) setSelected(null)
    else if (isYourPiece) setSelected(square)
    else if (selected !== null) submit(selected, square)
  }

  /** One rung up the ladder. Any press makes the review a slip, counted once per move. */
  const hint = () => {
    if (rungs.next === null) return
    slipOnce()
    setPressed({ ply, asked: press(rungs) })
  }

  // The board's square layers.
  const line = useMemo(() => replayUcis(drill.moves), [drill.moves])
  const squareStyles: Record<string, CSSProperties> = {}
  const paint = (square: string, style: CSSProperties) => {
    squareStyles[square] = { ...squareStyles[square], ...style }
  }
  const last = drill.moves.at(-1)
  if (last) {
    paint(last.slice(0, 2), LAST_MOVE)
    paint(last.slice(2, 4), LAST_MOVE)
  }
  if (selected) paint(selected, SELECTED)
  if (flash) paint(flash.square, WRONG)
  if (yourMove && expected !== null) {
    if (rungs.shown.includes('piece')) paint(expected.slice(0, 2), RING)
    if (moveShown) paint(expected.slice(2, 4), RING)
  }

  // In Punish mode the drill's tree is the two-node punish tree: its 'm' node is the mistake and the punish.
  const punish = kind === 'punish' ? (drill.band.nodes.m ?? null) : null
  const leaf = completed ? (punish ?? graph.nodes[completed.leafId]) : null
  // The name row (practice-fork spec "Line names"): shown from the first move, and again when the line completes.
  const namedId = session.current?.leafId ?? completed?.leafId
  const named = useMemo(() => (namedId === undefined ? null : practiceName(tree, kind, namedId)), [tree, kind, namedId])
  const shownName = named?.display ?? config.name
  // A line back after a slip: the plan's entry in hand (the last one started) is a retry.
  const again = kind === 'lines' && session.plan.findLast((e) => e.state !== 'next')?.retryOf != null

  // The slip (practice-fork spec §8): after a wrong attempt, the tried move struck through, "not quite" and
  // what it costs, until the right move is played. Nothing here names the taught move.
  const taught = wrong && expected !== null ? tryMove(drill.fen, expected) : null
  const struck = wrong && tried !== null && tried.ply === ply ? tried.san : null
  const evalAt = (fen: string): Evaluation | undefined => {
    const key = positionKey(fen)
    return Object.hasOwn(evals.evals, key) ? evals.evals[key] : undefined
  }
  const slipCost =
    taught && tried !== null && tried.ply === ply ? consequence(evalAt(taught.fenAfter), evalAt(tried.fenAfter), side, tried.san) : null

  let title: ReactNode
  let sub: string
  let tone: 'ink' | 'danger' | 'success' = 'ink'
  const what = kind === 'punish' ? 'punishes' : 'moves'
  if (sessionDone) {
    const { clean, lines } = planScore(session.plan)
    title = lines === 0 ? 'Session done' : `Session done · ${clean} of ${lines} clean`
    tone = 'success'
    sub = stop === 'cap' ? `That’s ${session.newAllowance} new moves this session.` : stop === 'caught-up' ? 'All caught up.' : ''
  } else if (stop === 'cap') {
    title = `That’s ${session.newAllowance} new ${what} this session`
    tone = 'success'
    sub = 'Learn more now, or let them settle and come back tomorrow.'
  } else if (stop === 'caught-up') {
    title = 'All caught up'
    tone = 'success'
    sub =
      kind === 'punish' && drill.band.nodes.m === undefined && Object.values(graph.nodes).every((n) => !n.mistakes?.length)
        ? 'No mistakes to punish here yet.'
        : `Nothing is due right now. Come back tomorrow, or review anyway.`
  } else if (drill.status === 'complete') {
    title = kind === 'punish' ? 'Punished!' : 'Line complete!'
    tone = 'success'
    const slips = completed?.slips ?? 0
    if (kind === 'punish') {
      const tail = slips === 0 ? 'Clean, first try.' : `${slips} ${slips === 1 ? 'slip' : 'slips'}; it will come back sooner.`
      sub = punish?.opponentMove && punish.learnerMove ? `${shownName} ${punish.learnerMove.san}! ${tail}` : tail
    } else {
      const tail = `${hand.clean} of ${hand.played} clean.` // your moves played by hand; the replay is not counted
      sub = leaf ? `${shownName} · ${formatPercent(leaf.pathShare)} of games. ${tail}` : tail
    }
  } else if (replaying || (playsItself && !opponentToMove)) {
    title = 'Replaying…'
    sub = ''
  } else if (opponentToMove) {
    title = kind === 'punish' ? `${SIDE_NAME[opponent]} leaves the book…` : `${SIDE_NAME[opponent]} replies…`
    sub = kind === 'punish' ? 'A common mistake is on its way.' : 'A common reply is on its way.'
  } else if (wrong) {
    title = 'Not quite'
    tone = 'danger'
    sub = kind === 'punish' ? 'That doesn’t punish it. Try again, or take a hint.' : 'That’s not the book move here. Try again, or take a hint.'
  } else {
    title = kind === 'punish' ? 'Punish it' : 'Your move'
    sub =
      kind === 'punish'
        ? 'The opponent just left the book. Find the move that makes it cost.'
        : `Play ${SIDE_NAME[side]}’s move. The tree is hidden, so it’s all from memory.`
  }

  const sans = line.map((m) => m.san)

  return (
    <>
      <section className="practice-area">
        <div className="practice-column">
          <div className="practice-label-row">
            <span className="practice-side">
              <span className="side-swatch" data-side={opponent} aria-hidden="true" />
              Opponent · typical replies
            </span>
            {opponentToMove && !replaying && (
              <span className="practice-thinking" data-testid="practice-thinking">
                Thinking…
              </span>
            )}
          </div>
          <Board
            fen={drill.fen}
            orientation={side}
            options={{
              id: 'practice',
              allowDragging: yourMove,
              canDragPiece,
              onPieceDrop,
              onSquareClick,
              squareStyles,
              ...(reduced ? { showAnimations: false } : replayTo > 0 && ply <= replayTo ? { animationDurationInMs: REPLAY_ANIMATION_MS } : {}),
            }}
          >
            {fork && forkShown && <ForkOverlay fork={fork} orientation={side} now={ply > fork.ply} />}
            {drill.status === 'complete' && (
              <div className="success-chip practice-done-chip" data-testid="practice-done-chip">
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="10" cy="10" r="10" />
                  <path d="M2.5 6.2l2.3 2.3 4.7-5" transform="translate(4 4)" />
                </svg>
                {stopped ? 'Line complete!' : 'Line complete! Next line coming up…'}
              </div>
            )}
          </Board>
          <div className="practice-label-row">
            <span className="practice-side">
              <span className="side-swatch" data-side={side} aria-hidden="true" />
              You · {SIDE_NAME[side]}
            </span>
            <span className="practice-how">Click a piece, then its square — or drag it.</span>
          </div>
        </div>
      </section>

      <aside className="practice-panel">
        <div className="practice-status">
          <div className="practice-status-top">
            <div className="micro-label">Practice · {config.name}</div>
            <div className="button-group practice-kind" role="group" aria-label="What to practise">
              <button
                type="button"
                data-testid="practice-kind-lines"
                aria-pressed={kind === 'lines'}
                onClick={() => kind !== 'lines' && onKindChange('lines')}
              >
                Lines
              </button>
              <button
                type="button"
                data-testid="practice-kind-punish"
                aria-pressed={kind === 'punish'}
                onClick={() => kind !== 'punish' && onKindChange('punish')}
              >
                Punish
              </button>
            </div>
          </div>
          {kind === 'lines' && <PlanDots tree={tree} plan={session.plan} />}
          <h2 data-testid="drill-status" className="practice-title" data-tone={tone}>
            {title}
          </h2>
          <p data-testid="practice-sub" className="practice-sub">
            {sub}
          </p>
          {cue && !wrong && (
            <p className="practice-cue" data-testid="practice-cue">
              {newMove && !attemptedWrong && (
                <span className="cue-new" data-testid="cue-new">
                  New
                </span>
              )}
              {cue.piece && <b>{cue.piece}</b>} {cue.text}
            </p>
          )}
          {wrong && (
            <p className="practice-slip" data-testid="practice-slip">
              <span className="practice-slip-head">
                {struck && <s data-testid="slip-move">{struck}</s>} not quite
              </span>
              {cue && (
                <span className="practice-cue" data-testid="practice-cue">
                  {cue.piece && <b>{cue.piece}</b>} {cue.text}
                </span>
              )}
              {slipCost && (
                <span className="slip-consequence" data-testid="slip-consequence" data-kind={slipCost.kind}>
                  {slipCost.text}
                </span>
              )}
            </p>
          )}
          {drill.status === 'complete' && completed && kind === 'lines' && (
            <div className="practice-done-actions">
              <button type="button" className="btn-secondary practice-review" data-testid="practice-review" onClick={onReviewLine}>
                Review this line
              </button>
              <button type="button" className="btn-primary practice-review" data-testid="practice-play-on" onClick={onPlayOn}>
                Play on
              </button>
            </div>
          )}
          {stop === 'more' && (
            <button type="button" className="btn-primary practice-stop-action" data-testid="practice-keep-going" onClick={onKeepGoing}>
              Keep going
            </button>
          )}
          {stop === 'cap' && (
            <button type="button" className="btn-primary practice-stop-action" data-testid="practice-learn-more" onClick={onLearnMore}>
              Learn {NEW_PER_SESSION} more
            </button>
          )}
          {stop === 'caught-up' && (
            <button
              type="button"
              className="btn-primary practice-stop-action"
              data-testid="practice-review-anyway"
              onClick={onReviewAnyway}
            >
              Review anyway
            </button>
          )}
        </div>

        <div className="practice-actions">
          <button
            type="button"
            data-testid="practice-hint"
            disabled={!yourMove || expected === null || rungs.next === null}
            onClick={hint}
          >
            Hint{rungs.next && <span className="hint-rung"> {rungs.next}</span>}
          </button>
          <button type="button" className="practice-skip" data-testid="practice-skip" disabled={stopped} onClick={onSkip}>
            Skip line
          </button>
        </div>

        {(!stopped || drill.status === 'complete') && (
          <div className="practice-list">
            <div className="practice-list-head">
              <span data-testid="practice-line-no">
                {kind === 'punish' ? 'Punish' : 'Line'} {session.lineNo}
              </span>
              {named?.context && (
                <small className="practice-line-context" data-testid="practice-line-context">
                  {named.context}
                </small>
              )}
              <span className="practice-line-name" data-testid="practice-line-name">
                {shownName}
              </span>
              {again && (
                <small className="practice-line-again" data-testid="practice-line-again">
                  again
                </small>
              )}
            </div>
            <ol data-testid="drill-line" className="move-rows" data-line={formatLine(sans)}>
              <MoveRows
                sans={sans}
                renderMove={(i, san) => (
                  <span className="move-cell" data-testid="drill-move" aria-current={i === sans.length - 1 ? 'step' : undefined}>
                    {san}
                  </span>
                )}
              />
            </ol>
          </div>
        )}

        <div className="practice-counters">
          <div className="practice-counter-grid">
            <div className="practice-counter">
              <span className="practice-counter-value" data-testid="practice-done">
                {session.done}
              </span>
              <span className="practice-counter-caption">{kind === 'punish' ? 'punishes done' : 'lines done'}</span>
            </div>
            <div className="practice-counter">
              <span className="practice-counter-value" data-testid="practice-accuracy">
                {accuracy(session)}
              </span>
              <span className="practice-counter-caption">first-try accuracy</span>
            </div>
          </div>
          <div className="practice-progress-row">
            <span data-testid="practice-due">Due today: {dueToday}</span>
            <span data-testid="practice-new">
              New this session: {session.introduced.length}/{session.newAllowance}
            </span>
          </div>
        </div>
      </aside>
    </>
  )
}
