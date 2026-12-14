import { useEffect, useEffectEvent, useId, useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import type { Square } from 'chess.js'
import type { PieceDropHandlerArgs, PieceHandlerArgs, SquareHandlerArgs } from 'react-chessboard'
import { moverAt } from '../analysis/stages'
import { useOpeningData } from '../data/registry'
import { expectedMove, submitMove } from '../drill'
import { lichessAnalysisUrl } from '../game/score'
import type { DrillState, Rng } from '../drill'
import { ignoreKey, isShortcut } from '../keys'
import { BOARD_SLIDE_MS, prefersReducedMotion } from '../motion'
import type { Side } from '../openings'
import type { ChapterStatus } from '../practice/chapters'
import { judgeTry } from '../practice/consequence'
import type { Consequence } from '../practice/consequence'
import { parseCue } from '../practice/cue'
import { lineFork } from '../practice/fork'
import type { LineFork } from '../practice/fork'
import { givesAway } from '../practice/giveAway'
import { heardMove } from '../practice/heard'
import { cleanReview, ladder, press } from '../practice/hint'
import type { WrongAttempts } from '../practice/hint'
import { practiceName } from '../practice/names'
import { planRows, planScore } from '../practice/plan'
import type { PlanEnd } from '../practice/plan'
import { playItself, replayEnd, takeOver, whoPlays } from '../practice/ply'
import { lineResult, sessionResult } from '../practice/result'
import { NEW_PER_SESSION } from '../practice/session'
import type { PracticeSession } from '../practice/session'
import { learnHash } from '../route'
import { play } from '../sound/player'
import { DONE_AFTER_MS, WRONG_GAIN, useMoveSound, useSoundWhen } from '../sound/useMoveSound'
import { moveKey } from '../tree/annotations'
import { formatLine, replayUcis, uciToSan } from '../tree/format'
import { oneTree } from '../tree/types'
import { ChapterList, ChapterPicker } from './ChapterPicker'
import { ForkOverlay } from './ForkOverlay'
import { LinePanel, LineStrip } from './LinePanel'
import type { LineCell } from './LinePanel'
import { PlanDots } from './PlanDots'
import { PRACTICE_ACTIONS_ID, PracticeFoot } from './PracticeFoot'
import { KindToggle, PracticeHeader } from './PracticeHeader'
import type { PracticeMode } from './PracticeHeader'
import { SessionSheet } from './SessionSheet'
import { SessionPanel } from './SessionPanel'
import type { SessionRow } from './SessionPanel'
import { Board } from './StudyBoard'
import { TypedMove } from './TypedMove'
import { LAST_MOVE, SELECTED, WRONG, checkLayers, destinationLayers, paintSquares } from './boardMarks'
import type { SquareLayer } from './boardMarks'
import { Unbroken } from './Unbroken'
import { noteFor } from './lineView'
import { skipToControls } from './skipToControls'
import { usePhone, useWide } from './useWide'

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

// The hint's rings on its squares (tokens in App.css), drawn as shadows over the board's other marks (boardMarks).
const RING: CSSProperties = { boxShadow: 'inset 0 0 0 4px var(--hint-ring)' }

const SIDE_NAME: Record<Side, string> = { white: 'White', black: 'Black' }

/** The key a primary foot action answers to (Next, a stop's one action): shown, not read (the button is). */
const ENTER_KEY = <kbd aria-hidden="true">↵</kbd>

/** One of your moves played by hand on a line: its ply and whether its review was clean. */
export interface HandMove {
  ply: number
  clean: boolean
}

/**
 * What This line and the result are drawn from, beyond the moves: your moves played by hand, where the line's
 * replay ended and its fork. Handed up with each drill update and kept with the completed line, so a panel mounted
 * again on it (after a bot game) shows the same result, cues, slip marks and muted replies (ui-ux 1.1).
 */
export interface LineSoFar {
  hand: HandMove[]
  replayTo: number
  fork: LineFork | null
}

/** The line just completed: its leaf, how many slips it took (the session has already cleared it), and what it showed. */
export interface CompletedLine extends LineSoFar {
  leafId: string
  slips: number
}

/** What Practice drills: whole lines, or the punishes of the tree's mistakes (gamification "Deviation drills"). */
export type PracticeKind = 'lines' | 'punish'

interface PracticePanelProps {
  /** Lines or Punish; the toggle in the panel switches, which starts a fresh session (or Masters, a master game). */
  kind: PracticeKind
  onKindChange: (kind: PracticeMode) => void
  /** The opening has master games: the toggle offers Masters (ui-ux 25). */
  masters: boolean
  drill: DrillState
  session: PracticeSession
  /**
   * Why no line is in hand or to come, if so: the plan has ended ('more': "Keep going") or the session has
   * stopped at its New allowance or caught up. Lines get it from `planEnd`, Punish from its last pick.
   */
  stop: PlanEnd | null
  /**
   * At a stop with nothing left due here, the opening with the most moves due elsewhere (ui-ux 8.1): the stop's one
   * action is then "Next: {name} · {due} due", Practice there, and the stop's own actions stay beside it, plain.
   */
  nextOpening: { openingId: string; name: string; due: number } | null
  /** Today's reviews against today's goal: the ring in the session panel. */
  today: { reviews: number; goal: number }
  completed: CompletedLine | null
  rng: Rng
  /** A new drill state, with the line so far (your moves played by hand: the one just played included). */
  onDrill: (next: DrillState, line: LineSoFar) => void
  onSlip: () => void
  onSkip: () => void
  onNextLine: () => void
  /** "Keep going": the plan is done and more is due; the next lines are planned. */
  onKeepGoing: () => void
  /** "Learn 10 more": the session's New allowance is used up; it grows by 10 and a line follows. */
  onLearnMore: () => void
  /** "Review anyway": the session is caught up, but you go on by weight. */
  onReviewAnyway: () => void
  /** "Review": Explore on the completed line. */
  onReviewLine: () => void
  /** One review of your move `key` once it's played: clean, or a slip (progress spec "What counts as a review"). */
  onReview: (key: string, clean: boolean) => void
  /** Whether your move `key` is New in the record: its idea cue then shows by itself (practice-fork spec §6). */
  isNew: (key: string) => boolean
  /** "Play on" at the end of a line: a bot game from this position (gamification "Bot games"). */
  onPlayOn: () => void
  /** The opening's chapters and the current one (practice-chapters); Lines only. */
  chapters: { list: ChapterStatus[]; current: string | null }
  /** A chapter picked in the header: new lines come from it, from a new plan. */
  onPickChapter: (id: string) => void
  /** "Next chapter": the current chapter has no New move left. */
  onNextChapter: () => void
}

/** The last legal wrong attempt at a ply: its SAN and what it costs (null when no data covers it). */
interface Tried {
  ply: number
  san: string
  consequence: Consequence | null
}

/** No wrong attempt yet at the move you're on. */
const NO_WRONG_ATTEMPTS: WrongAttempts = { notAlsoGood: false, alsoGood: false }

/**
 * Focused Practice (practice-fork spec §8): This line | the header, the board and the foot | the session. The
 * side panels are rendered only when the window is wide enough. Remounted (via `key`) for every new line, and
 * when the session stops (its plan done, its New allowance used up, or caught up), which resets the selection,
 * rings and flags. Stopped with no line just played, the board rests at the start and nothing plays on it.
 */
export function PracticePanel({
  kind,
  onKindChange,
  masters,
  drill,
  session,
  stop,
  nextOpening,
  today,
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
  chapters,
  onPickChapter,
  onNextChapter,
}: PracticePanelProps) {
  const { config, tree, evals, notes } = useOpeningData()
  const graph = useMemo(() => oneTree(tree), [tree])
  const side = config.learner // you; the opponent plays the other side
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const wide = useWide()
  // On a phone the line's name opens a sheet with the chapters and Lines/Punish (ui-ux 19); while it is open the
  // reply and the next line wait, as for an open note.
  const phone = usePhone()
  const [sheetOpen, setSheetOpen] = useState(false)
  const sheetId = useId()
  const yours = side === 'white' ? 'w' : 'b' // chess.js colour and react-chessboard pieceType prefix
  const [selected, setSelected] = useState<string | null>(null)
  const [dragFrom, setDragFrom] = useState<string | null>(null) // the piece held in a drag, if one is
  const [flash, setFlash] = useState<{ square: string; seq: number } | null>(null)
  const [pressed, setPressed] = useState({ ply: 0, asked: 0 }) // the rungs Hint presses asked for at a ply
  const [attempts, setAttempts] = useState<WrongAttempts & { ply: number }>({ ply: -1, ...NO_WRONG_ATTEMPTS }) // the wrong attempts at a ply
  const [tried, setTried] = useState<Tried | null>(null)
  const [dropped, setDropped] = useState(-1) // the ply of your last move dropped or clicked on the board: no slide
  const [typingAt, setTypingAt] = useState<number | null>(null) // the ply "/" opened the move field at (ui-ux 8.2)

  const [reduced] = useState(prefersReducedMotion)
  // Mounted again on a completed line (back from a bot game): what it showed, kept with it.
  const resumed = drill.status === 'complete' ? completed : null
  // Your moves played by hand on this line: the ply of each and whether its review was clean.
  const [hand, setHand] = useState<HandMove[]>(() => resumed?.hand ?? [])
  const handClean = hand.filter((h) => h.clean).length
  const lastHand = hand.at(-1)?.ply ?? -1
  const line = useMemo(() => replayUcis(drill.moves), [drill.moves])
  // The note open in the foot (easier-learning 04), by its move's ply: Why's (your last move by hand) or a move
  // clicked in This line. A try at your move or a Hint press closes it, as does Escape or a second press.
  const [noteAt, setNoteAt] = useState<number | null>(null)
  const toggleNote = (at: number) => setNoteAt((open) => (open === at ? null : at))

  const stopped = stop !== null
  const settled = kind === 'lines' ? session.settled : NONE_SETTLED
  const who = stopped ? null : whoPlays(drill, settled)
  // This line's fork and where its replay ends, as they were when the line started (the panel is mounted once
  // per line): the replay goes no further than the fork.
  const [fork] = useState(() =>
    resumed !== null
      ? resumed.fork
      : stopped || kind !== 'lines' || session.current === null
        ? null
        : lineFork(tree, session.played, session.current.leafId),
  )
  const [replayTo] = useState(() => (resumed !== null ? resumed.replayTo : stopped ? 0 : Math.min(replayEnd(drill, settled), fork?.ply ?? Infinity)))
  const soFar = (played: HandMove[]): LineSoFar => ({ hand: played, replayTo, fork })
  // The end of a plan that had lines ("Session done"), as against a session with nothing to start on.
  const sessionDone = stopped && kind === 'lines' && session.plan.length > 0
  const ply = drill.moves.length
  const yourMove = who === 'you'
  const playsItself = who === 'self'
  const replaying = playsItself && ply < replayTo
  // The ply just played was the replay's: a quicker slide, and a quieter knock.
  const replayed = replayTo > 0 && ply <= replayTo
  // The fork: a pause before its reply when every ply so far played itself; shown from then until your next
  // move by hand, or the end of the line.
  const forkPause = fork !== null && playsItself && ply === fork.ply && hand.length === 0
  const forkShown = fork !== null && !stopped && drill.status !== 'complete' && ply >= fork.ply && lastHand <= fork.ply
  const skippable = replaying || forkPause
  const opponentToMove = playsItself && drill.status === 'opponent-to-move'
  const expected = expectedMove(drill)
  const wrong = yourMove && (drill.lastResult === 'wrong' || drill.lastResult === 'illegal')

  // Any wrong attempt at the move you're on, also good or not: the ladder counts it.
  const attemptsHere = attempts.ply === ply ? attempts : NO_WRONG_ATTEMPTS
  const attemptedWrong = attemptsHere.notAlsoGood || attemptsHere.alsoGood

  // The hint ladder at the move you're on (ADR 0013): its idea cue (lines only), showing by itself on a New move;
  // a wrong attempt on a New move shows the move, and each wrong attempt on a Learning or Known move climbs a rung,
  // an also-good one too (ADR 0014). An illegal move is a wrong attempt (a slip, as before), but the climb counts the
  // legal ones (`DrillState.wrongAttempts`), at least one once there was any.
  const yourKey = yourMove && expected !== null ? moveKey(drill.fen, expected) : null
  const cueText = kind === 'lines' && yourKey !== null && notes.cues && Object.hasOwn(notes.cues, yourKey) ? notes.cues[yourKey] : null
  const newMove = yourKey !== null && isNew(yourKey)
  const presses = pressed.ply === ply ? pressed.asked : 0
  const wrongAttempts = attemptedWrong ? Math.max(1, drill.wrongAttempts) : 0
  const rungs = ladder({ cue: cueText !== null, isNew: newMove, wrongAttempts }, presses)
  const moveShown = rungs.shown.includes('move')
  const cue = cueText !== null && rungs.shown.includes('idea') ? parseCue(cueText) : null
  // The line's result counts moves, not presses: the first attempt or press that makes the move's review a slip
  // (`cleanReview`) is its one slip; an also-good attempt on a New move is none (ADR 0014).
  const cleanSoFar = cleanReview({ isNew: newMove }, attemptsHere, presses)
  const slipIfNow = (next: WrongAttempts, asked: number) => {
    if (cleanSoFar && !cleanReview({ isNew: newMove }, next, asked)) onSlip()
  }

  // A note that names the move you are asked for on a Learning or Known move (or punish) is not offered until it is
  // played: Why and This line would give away what you are to recall. On a New move every note is (the move is
  // taught there). A note named so stays shut even if it was open.
  const askedMove = yourMove && expected !== null && !newMove ? { san: uciToSan(drill.fen, expected), to: expected.slice(2, 4) } : null
  const offeredNote = (i: number): string | undefined => {
    const note = noteFor(notes, line, i)
    return note !== undefined && askedMove !== null && givesAway(note, askedMove) ? undefined : note
  }
  const noteText = noteAt === null ? undefined : offeredNote(noteAt)
  const noteOpen = noteText !== undefined
  const whyNote = offeredNote(lastHand)

  // Timers call the latest props through effect events; a newer drill state cancels a pending one.
  // A ply that plays itself (the opponent's, or yours when settled) is no review.
  const selfDelay = replaying ? (ply === 0 ? REPLAY_START_MS : REPLAY_PLY_MS) : forkPause ? FORK_PAUSE_MS : OPPONENT_MS
  // An open note holds the ply at the normal pace (the reply); the replay and the fork pause go on.
  const selfPlay = useEffectEvent(() => onDrill(playItself(drill, rng), soFar(hand)))
  const held = (noteOpen || sheetOpen) && !replaying && !forkPause
  useEffect(() => {
    if (!playsItself || held) return
    const timer = setTimeout(selfPlay, selfDelay)
    return () => clearTimeout(timer)
  }, [drill, playsItself, selfDelay, held])

  // Skip the replay: Space, Enter, → or a click on the board goes to the first ply that waits for you.
  const skipReplay = useEffectEvent(() => onDrill(takeOver(drill, settled, rng), soFar(hand)))
  useEffect(() => {
    if (!skippable) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== ' ' && e.key !== 'Enter' && e.key !== 'ArrowRight') || ignoreKey(e)) return
      e.preventDefault()
      skipReplay()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [skippable])

  const playMoveRung = useEffectEvent(() => {
    if (expected === null) return
    setSelected(null)
    setNoteAt(null)
    const played = [...hand, { ply, clean: false }] // the move rung is a slip
    onDrill(submitMove(drill, expected), soFar(played))
    onReview(moveKey(drill.fen, expected), false)
    setHand(played)
  })
  // The move rung plays the move by itself, but not a New move's: that one you play (ADR 0013). Whether the move
  // is New doesn't change while it waits: its review is written only once it's played.
  useEffect(() => {
    if (!moveShown || !yourMove || newMove) return
    const timer = setTimeout(playMoveRung, SHOW_MOVE_MS)
    return () => clearTimeout(timer)
  }, [moveShown, ply, yourMove, newMove])

  // After the plan's last line nothing follows by itself; an open note holds the next line until it closes.
  const nextLine = useEffectEvent(() => onNextLine())
  useEffect(() => {
    if (drill.status !== 'complete' || stopped || noteOpen || sheetOpen) return
    const timer = setTimeout(nextLine, NEXT_LINE_MS)
    return () => clearTimeout(timer)
  }, [drill.status, stopped, noteOpen, sheetOpen])

  // A stop's one action (ui-ux 4.2): Keep going, Learn 10 more, Next chapter, or Review anyway when caught up; or,
  // with nothing left due here and moves due in another opening, Practice there (ui-ux 8.1).
  const next = nextOpening === null ? null : { ...nextOpening, href: learnHash(nextOpening.openingId, undefined, 'practice') }
  const ownAction = stop === null ? null : { more: onKeepGoing, cap: onLearnMore, 'chapter-done': onNextChapter, 'caught-up': onReviewAnyway }[stop]
  const stopAction =
    next === null
      ? ownAction
      : () => {
          location.hash = next.href
        }
  // Whether the stop's own action is the primary one (no other opening to go to).
  const ownPrimary = next === null
  // Enter is the next step: Next after a line, else a stop's one action (a button or link in focus keeps the key).
  const complete = drill.status === 'complete'
  const enter = useEffectEvent(() => (stopAction !== null ? stopAction() : nextLine()))
  useEffect(() => {
    if (!complete && !stopped) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || ignoreKey(e)) return
      e.preventDefault()
      enter()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [complete, stopped])

  // Escape closes the note (not while a dialog or menu over the page takes it).
  useEffect(() => {
    if (!noteOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !ignoreKey(e)) setNoteAt(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [noteOpen])

  useEffect(() => {
    if (flash === null) return
    const timer = setTimeout(() => setFlash(null), WRONG_FLASH_MS)
    return () => clearTimeout(timer)
  }, [flash])

  // Board sound (ADR 0016): each ply as it lands (your move dropped or clicked at once, anything else after its
  // slide; a replay's quieter), and "done" once the line is complete. A mount or a jump is silent.
  const landMs = dropped === ply - 1 ? 0 : replayed ? REPLAY_ANIMATION_MS : BOARD_SLIDE_MS
  useMoveSound(drill.moves, { quiet: replayed, landMs })
  useSoundWhen(drill.status === 'complete', 'done', { landMs, afterMs: DONE_AFTER_MS })

  const pieceAt = (square: string) => new Chess(drill.fen).get(square as Square)

  /** Submits from→to (auto-queening a pawn on the last rank); true if it was the book move. */
  const submit = (from: string, to: string): boolean => {
    const promotes = pieceAt(from)?.type === 'p' && (to[1] === '8' || to[1] === '1')
    return tryMove(from + to + (promotes ? 'q' : ''))
  }

  /** Tries your move (standard UCI), dropped, clicked or typed: a try like any; true if it was the book move. */
  const tryMove = (uci: string): boolean => {
    const next = submitMove(drill, uci)
    setNoteAt(null)
    if (next.lastResult === 'correct') {
      setSelected(null)
      // Exactly one review per move, once it's played.
      const clean = cleanSoFar
      const played = [...hand, { ply, clean }]
      onDrill(next, soFar(played))
      onReview(moveKey(drill.fen, uci), clean)
      setHand(played)
      setDropped(ply)
      return true
    }
    onDrill(next, soFar(hand))
    // Wrong or illegal: keep the selection and say what a legal one costs against the taught move (`judgeTry`). A
    // move as good as the taught one is said in a neutral tone; any other flashes the target, and it is the move's
    // slip if none came before.
    const attempt =
      next.lastResult === 'wrong' && expected !== null ? { san: uciToSan(drill.fen, uci), consequence: judgeTry(evals, drill.fen, expected, uci, side) } : null
    const alsoGood = attempt?.consequence?.kind === 'equal'
    const after = alsoGood ? { ...attemptsHere, alsoGood } : { ...attemptsHere, notAlsoGood: true }
    if (!alsoGood) {
      setFlash((f) => ({ square: uci.slice(2, 4), seq: (f?.seq ?? 0) + 1 }))
      play('wrong', { gain: WRONG_GAIN })
    }
    slipIfNow(after, presses)
    setAttempts({ ply, ...after })
    setTried(attempt ? { ply, ...attempt } : null)
    return false
  }

  const onPieceDrop = ({ sourceSquare, targetSquare }: PieceDropHandlerArgs): boolean => {
    setDragFrom(null)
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
    if (skippable) return onDrill(takeOver(drill, settled, rng), soFar(hand))
    if (!yourMove) return
    const isYourPiece = pieceAt(square)?.color === yours
    if (square === selected) setSelected(null)
    else if (isYourPiece) setSelected(square)
    else if (selected !== null) submit(selected, square)
  }

  /** A move typed in the field: closed, then tried as a drop is (a wrong one's slip line then shows). */
  const typed = (uci: string) => {
    setTypingAt(null)
    tryMove(uci)
  }

  /** One rung up the ladder. Any press makes the review a slip, counted once per move. */
  const hint = () => {
    if (rungs.next === null) return
    const asked = press(rungs)
    slipIfNow(attemptsHere, asked)
    setNoteAt(null)
    setPressed({ ply, asked })
  }

  // H and S (ui-ux 4.4): Hint and Skip, while their buttons are shown (and Hint's enabled), through the key filter.
  const playing = !stopped && !complete
  const canHint = playing && rungs.next !== null && yourMove && expected !== null
  // "/" opens the move field on your move (ui-ux 8.2); it closes with the move played, or when the ply moves on.
  const canType = playing && yourMove && expected !== null
  const typing = canType && typingAt === ply
  const onShortcut = useEffectEvent((e: KeyboardEvent) => {
    if (canType && !typing && isShortcut(e, '/')) {
      e.preventDefault() // not typed into the field it opens
      setTypingAt(ply)
    } else if (canHint && isShortcut(e, 'h')) {
      e.preventDefault()
      hint()
    } else if (playing && isShortcut(e, 's')) {
      e.preventDefault()
      onSkip()
    }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onShortcut(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The board's square layers, bottom first: the last move, the piece picked, a wrong try's flash; on your move the
  // picked (or held) piece's legal moves, every one alike (a dot is no hint); the glow under a king in check; the
  // hint's rings: the piece rung rings the from-square, the move rung both (a New move's ladder has no piece rung).
  const layers: SquareLayer[] = []
  const last = drill.moves.at(-1)
  if (last) layers.push([last.slice(0, 2), LAST_MOVE], [last.slice(2, 4), LAST_MOVE])
  if (selected) layers.push([selected, SELECTED])
  if (flash) layers.push([flash.square, WRONG])
  if (yourMove) layers.push(...destinationLayers(drill.fen, dragFrom ?? selected))
  layers.push(...checkLayers(drill.fen))
  if (yourMove && expected !== null) {
    if (rungs.shown.includes('piece') || moveShown) layers.push([expected.slice(0, 2), RING])
    if (moveShown) layers.push([expected.slice(2, 4), RING])
  }
  const squareStyles = paintSquares(layers)

  // The header's name (practice-fork spec "Line names"): from the first move, and still there when the line completes.
  const namedId = session.current?.leafId ?? completed?.leafId
  const named = useMemo(() => (namedId === undefined ? null : practiceName(tree, kind, namedId)), [tree, kind, namedId])
  // A line (or punish) back after a slip: the plan's entry in hand (the last one started) is a retry.
  const again = session.plan.findLast((e) => e.state !== 'next')?.retryOf != null

  // The slip (practice-fork spec §8): after a wrong attempt, the tried move struck through, "not quite" and
  // what it costs, until the right move is played; a move as good as the taught one says so instead, in a neutral
  // tone (easier-learning 05). Nothing here names the taught move.
  const lastTry = wrong && tried !== null && tried.ply === ply ? tried : null
  const slipCost = lastTry?.consequence ?? null
  const alsoGoodNow = slipCost?.kind === 'equal'

  // The status, announced by a visually hidden live region: the turn, a wrong attempt, the result, the stop.
  // What shows instead is the board, the cue and the foot's result (ADR 0015).
  const what = kind === 'punish' ? 'punishes' : 'moves'
  const noMistakes = kind === 'punish' && Object.values(graph.nodes).every((n) => !n.mistakes?.length)
  // The line's result (no count when no move was played by hand: "Line complete"), and the plan's at its end.
  const lineOutcome = lineResult(handClean, hand.length)
  const counted = hand.length === 0 ? null : lineOutcome.text
  const score = planScore(session.plan)
  let status: string
  let stopText: string | null = null // a stop's one line, beside its action; after a plan's lines, in its result
  const chapterName = chapters.list.find((c) => c.chapter.id === chapters.current)?.chapter.name
  const chapterDone = chapterName === undefined ? 'All caught up' : `All caught up in ${chapterName}`
  if (sessionDone) {
    status = sessionResult(score, null).text
    if (stop === 'caught-up') stopText = 'All caught up'
    if (stop === 'chapter-done') stopText = chapterDone
  } else if (stop === 'chapter-done') {
    status = stopText = chapterDone
  } else if (stop === 'cap') {
    status = stopText = `That’s ${session.newAllowance} new ${what} this session`
  } else if (stop === 'caught-up') {
    status = 'All caught up'
    stopText = noMistakes ? 'No mistakes to punish here yet' : status
  } else if (complete) status = kind === 'punish' ? 'Punished!' : 'Line complete!'
  else if (replaying || (playsItself && !opponentToMove)) status = 'Replaying…'
  else if (opponentToMove) status = kind === 'punish' ? `${SIDE_NAME[opponent]} leaves the book…` : `${SIDE_NAME[opponent]} replies…`
  else if (wrong) status = alsoGoodNow ? 'Also good' : 'Not quite'
  else status = kind === 'punish' ? 'Punish it' : 'Your move'
  // A punish at desktop width, before your first try (ui-ux 4.5): the status title in the foot, in the cue's place
  // (Punish has no cues). Below 1100px the line so far is there instead.
  const punishIt = wide && kind === 'punish' && status === 'Punish it' && !attemptedWrong
  // After the plan's last line the session's result is the status; the line's own follows, named. A line with no
  // move played by hand has no count to say ("Line complete!" alone, never "0 of 0").
  const lineSaid = !complete || counted === null ? null : sessionDone ? `This line: ${counted}` : counted
  const detail = [lineSaid, stopText === status ? null : stopText].filter((part) => part !== null).join('. ')
  // Before "Your move", what the opponent just played (ui-ux 3.6): the reply, the fork's new reply, the last ply of a
  // replay once it hands over; in Punish, the mistake ("White played 6.Nxe5?"). Its own span, so the status keeps its titles.
  const heard = yourMove ? heardMove(line.map((m) => m.san), side, kind === 'punish' ? { mistakeAt: drill.trunk.length } : {}) : ''
  // What the foot shows once a line is done (ADR 0015): the plan's result with its stop's line, else the line's.
  const outcome = sessionDone ? sessionResult(score, stopText) : complete ? lineOutcome : null

  // The moves so far, as the line panel shows them. A punish drill opens on its position: the moves to it are
  // muted like a replay, and the mistake takes the fork reply's accent.
  const accentPly = kind === 'punish' ? drill.trunk.length : (fork?.ply ?? -1)
  // The reply you are to answer keeps its note shut: it can give your move away.
  const toAnswer = !complete && line.length > 0 && moverAt(line.length - 1) === opponent ? line.length - 1 : -1
  const cells: LineCell[] = line.map((move, i) => {
    const mine = moverAt(i) === side
    const byHand = hand.find((h) => h.ply === i)
    const key = mine && byHand && kind === 'lines' ? moveKey(i === 0 ? DEFAULT_POSITION : line[i - 1].fen, move.uci) : null
    return {
      san: move.san,
      mine,
      replayed: mine ? byHand === undefined : i < replayTo,
      accent: i === accentPly,
      slipped: byHand?.clean === false,
      cue: key !== null && notes.cues && Object.hasOwn(notes.cues, key) ? parseCue(notes.cues[key]) : null,
      note: i === toAnswer || offeredNote(i) === undefined ? null : noteAt === i ? 'open' : 'closed',
    }
  })
  const rows: SessionRow[] = useMemo(
    () =>
      planRows(session.plan).flatMap((row) => {
        const name = practiceName(tree, kind, row.leafId)
        return name === null ? [] : [{ ...row, name }]
      }),
    [session.plan, tree, kind],
  )

  // The foot's left slot (PracticeFoot); the move field, when open, goes before it.
  const footLeft =
    noteText !== undefined ? (
      <p className="practice-note" data-testid="practice-note">
        {noteText}
      </p>
    ) : wrong ? (
      <p className="practice-slip" data-testid="practice-slip">
        {alsoGoodNow ? (
          <span className="slip-consequence" data-testid="slip-consequence" data-kind="equal">
            {slipCost.text}
          </span>
        ) : (
          <span className="practice-slip-head">
            {lastTry && <s data-testid="slip-move">{lastTry.san}</s>} not quite
          </span>
        )}
        {cue && (
          <span className="practice-cue" data-testid="practice-cue">
            {cue.piece && <b>{cue.piece}</b>} <Unbroken text={cue.text} />
          </span>
        )}
        {slipCost && !alsoGoodNow && (
          <span className="slip-consequence" data-testid="slip-consequence" data-kind={slipCost.kind}>
            {slipCost.text}
          </span>
        )}
      </p>
    ) : cue ? (
      <p className="practice-cue" data-testid="practice-cue" key={ply}>
        {newMove && !attemptedWrong && (
          <span className="cue-new" data-testid="cue-new">
            New
          </span>
        )}
        {cue.piece && <b>{cue.piece}</b>}{' '}
        <span className="cue-text">
          <Unbroken text={cue.text} />
        </span>
      </p>
    ) : punishIt ? (
      <p className="practice-cue" data-testid="practice-punish-it">
        {status}
      </p>
    ) : outcome !== null ? (
      <p className="practice-outcome" data-testid="practice-outcome" data-tone={outcome.tone}>
        {outcome.tone === 'success' && (
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="8" />
            <path d="M4.5 8.3l2.3 2.3 4.7-5" />
          </svg>
        )}
        {outcome.text}
      </p>
    ) : stopText !== null ? (
      <p className="practice-stop" data-testid="practice-stop">
        {stopText}
      </p>
    ) : !wide && cells.length > 0 ? (
      <LineStrip cells={cells} />
    ) : null

  const toggle = <KindToggle kind={kind} masters={masters} onChange={onKindChange} />
  const picker = kind === 'lines' && chapters.list.length > 0 ? <ChapterPicker chapters={chapters.list} current={chapters.current} onPick={onPickChapter} /> : null
  // The family only when it says something the chapter does not (a chapter sharing its family adds " · {reply}").
  const chapter = chapters.list.find((c) => c.chapter.id === chapters.current)?.chapter
  const chapterFamily = chapter?.name.replace(` · ${chapter.reply}`, '')
  const nameWithoutChapter = named !== null && kind === 'lines' && named.context === chapterFamily ? { ...named, context: null } : named
  return (
    <div className="practice-shell" data-wide={wide || undefined} data-testid="drill-line" data-line={formatLine(line.map((m) => m.san))}>
      <a className="skip-link" href={`#${PRACTICE_ACTIONS_ID}`} onClick={skipToControls}>
        Skip to controls
      </a>
      {wide && <LinePanel cells={cells} onNote={toggleNote} />}
      <section className="practice-main">
        <PracticeHeader
          kind={kind}
          name={nameWithoutChapter}
          no={session.lineNo}
          again={again}
          sheet={phone ? { open: sheetOpen, onOpen: () => setSheetOpen(true), id: sheetId, label: kind === 'punish' ? 'Punish' : (chapter?.name ?? 'Lines') } : undefined}
        >
          {/* With the side panels the session list has the chapter, the plan and the toggle; on a phone the sheet
              has the chapter and the toggle. */}
          {!wide && (
            <>
              {!phone && picker}
              <PlanDots tree={tree} kind={kind} plan={session.plan} />
              {!phone && toggle}
            </>
          )}
        </PracticeHeader>
        {phone && sheetOpen && (
          <SessionSheet id={sheetId} label="Session" onClose={() => setSheetOpen(false)}>
            <KindToggle
              kind={kind}
              masters={masters}
              onChange={(next) => {
                setSheetOpen(false)
                onKindChange(next)
              }}
            />
            {kind === 'lines' && chapters.list.length > 0 && (
              <ChapterList
                chapters={chapters.list}
                current={chapters.current}
                onPick={(id) => {
                  setSheetOpen(false)
                  if (id !== chapters.current) onPickChapter(id)
                }}
              />
            )}
          </SessionSheet>
        )}
        <div className="practice-board">
          <Board
            fen={drill.fen}
            orientation={side}
            options={{
              id: 'practice',
              allowDragging: yourMove,
              canDragPiece,
              onPieceDrag: ({ square }) => setDragFrom(square),
              onPieceDragCancel: () => setDragFrom(null),
              onPieceDrop,
              onSquareClick,
              squareStyles,
              ...(reduced ? { showAnimations: false } : replayed ? { animationDurationInMs: REPLAY_ANIMATION_MS } : {}),
            }}
          >
            {fork && forkShown && <ForkOverlay fork={fork} orientation={side} now={ply > fork.ply} />}
          </Board>
        </div>
        <PracticeFoot
          left={
            typing ? (
              <>
                <TypedMove fen={drill.fen} onMove={typed} onClose={() => setTypingAt(null)} />
                {footLeft}
              </>
            ) : (
              footLeft
            )
          }
        >
          {whyNote !== undefined && (
            <button type="button" data-testid="practice-why" aria-expanded={noteAt === lastHand} onClick={() => toggleNote(lastHand)}>
              Why
            </button>
          )}
          {playing && (
            <>
              {/* Gone once the ladder has nothing left to give; between your moves it waits, naming no rung. */}
              {rungs.next !== null && (
                <button type="button" data-testid="practice-hint" disabled={!yourMove || expected === null} onClick={hint}>
                  Hint{yourKey !== null && <span className="hint-rung"> {rungs.next}</span>}
                </button>
              )}
              <button type="button" data-testid="practice-skip" onClick={onSkip}>
                Skip
              </button>
            </>
          )}
          {complete && completed && kind === 'lines' && (
            <>
              <button type="button" data-testid="practice-review" onClick={onReviewLine}>
                Review
              </button>
              <button type="button" data-testid="practice-play-on" onClick={onPlayOn}>
                Play on
              </button>
              {/* The line's last position on Lichess's analysis board (ui-ux 8.3): only once it's played, so it can't
                  look up a move you are asked for. */}
              <a href={lichessAnalysisUrl(drill.fen, side)} target="_blank" rel="noopener noreferrer" data-testid="practice-analyse">
                Analyse
              </a>
            </>
          )}
          {complete && !stopped && (
            <button type="button" data-primary data-testid="practice-next" onClick={onNextLine}>
              Next {ENTER_KEY}
            </button>
          )}
          {/* A stop's one action is the primary one, with ↵ as Next has; Review anyway beside Next chapter stays plain.
              With another opening due, its link is the one action and the stop's own stay beside it, plain. */}
          {stop === 'more' && (
            <button type="button" data-primary data-testid="practice-keep-going" onClick={onKeepGoing}>
              Keep going {ENTER_KEY}
            </button>
          )}
          {stop === 'cap' && (
            <button type="button" data-primary={ownPrimary || undefined} data-testid="practice-learn-more" onClick={onLearnMore}>
              Learn {NEW_PER_SESSION} more{ownPrimary && <> {ENTER_KEY}</>}
            </button>
          )}
          {stop === 'chapter-done' && (
            <button type="button" data-testid="practice-review-anyway" onClick={onReviewAnyway}>
              Review anyway
            </button>
          )}
          {stop === 'chapter-done' && (
            <button type="button" data-primary={ownPrimary || undefined} data-testid="practice-next-chapter" onClick={onNextChapter}>
              Next chapter{ownPrimary && <> {ENTER_KEY}</>}
            </button>
          )}
          {stop === 'caught-up' && (
            <button type="button" data-primary={ownPrimary || undefined} data-testid="practice-review-anyway" onClick={onReviewAnyway}>
              Review anyway{ownPrimary && <> {ENTER_KEY}</>}
            </button>
          )}
          {next !== null && (
            <a href={next.href} data-primary data-testid="practice-next-opening">
              Next: {next.name} · {next.due} due {ENTER_KEY}
            </a>
          )}
        </PracticeFoot>
      </section>
      {wide && <SessionPanel toggle={toggle} today={today} listHead={picker} rows={rows} />}
      <p className="visually-hidden" role="status" data-testid="practice-live">
        <span data-testid="practice-heard">{heard}</span>
        {heard !== '' && ' '}
        <span data-testid="drill-status">{status}</span>
        {detail !== '' && <span data-testid="practice-result">{sessionDone ? '. ' : ' '}{detail}</span>}
      </p>
    </div>
  )
}
