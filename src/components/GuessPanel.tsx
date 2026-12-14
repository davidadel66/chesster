import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { moverAt } from '../analysis/stages'
import { useOpeningData } from '../data/registry'
import { isShortcut, useWindowKey } from '../keys'
import { BOARD_SLIDE_MS, prefersReducedMotion } from '../motion'
import { SIDE_LABEL } from '../openings'
import type { Side } from '../openings'
import { gameResult, gameTitle, goodGuess, guessMove, guessResult, guessCount, guessTurn, lastTreeNode, playOpponent, skipGuess, startGuess, taughtKeys } from '../practice/guess'
import type { GuessState } from '../practice/guess'
import { heardMove } from '../practice/heard'
import { play } from '../sound/player'
import { DONE_AFTER_MS, WRONG_GAIN, useMoveSound, useSoundWhen } from '../sound/useMoveSound'
import { formatLine, uciToSan } from '../tree/format'
import type { MasterGame } from '../tree/types'
import { MoveArrow } from './ForkOverlay'
import { LinePanel, LineStrip } from './LinePanel'
import type { LineCell } from './LinePanel'
import { OPPONENT_MS, SHOW_MOVE_MS } from './PracticePanel'
import { EnterKey, FootResult, PRACTICE_ACTIONS_ID, PracticeFoot } from './PracticeFoot'
import { SessionSheet, SheetName } from './SessionSheet'
import { useSessionSheet } from './useSessionSheet'
import { Board } from './StudyBoard'
import { paintSquares } from './boardMarks'
import { skipToControls } from './skipToControls'
import { useBoardInput } from './useBoardInput'
import { usePopover } from './usePopover'
import { useWide } from './useWide'

interface GuessPanelProps {
  /** The opening's master games (1–3), and the one to play. */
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

/** Your last guess other than the master's, said in the foot until the opponent's next move is on the board. */
interface Tried {
  ply: number
  san: string
  /** The move Lines teaches there (decisions #17): also good, said in a neutral tone. */
  alsoGood: boolean
}

/**
 * Masters (ui-ux 25, ADR 0019): a master game in the opening on Practice's shell, where you guess your side's moves.
 * It opens at the trunk's end; the opponent's moves play themselves at Practice's pace; a correct guess plays and
 * gets a ✓; the move Lines teaches there is also good (decisions #17: a neutral line, counted as guessed); any other
 * legal guess is struck through; after either, the master's move is shown with an arrow and played after
 * SHOW_MOVE_MS; Skip plays it. No plan, replay, fork, cues, hints or Why, and nothing recorded. Remounted (via `key`)
 * per game.
 *
 * The game's moves | the players, the board and the foot | the toggle and the games. Below 1100px one column:
 * the games' picker and the toggle under the players, the moves as one row in the foot. On a phone the players'
 * names open a sheet with the toggle and the games, as Practice's line name does (ui-ux 19).
 */
export function GuessPanel({ games, index, onPick, toggle, onReview }: GuessPanelProps) {
  const { config, tree } = useOpeningData()
  const side = config.learner
  const opponent: Side = side === 'white' ? 'black' : 'white'
  const wide = useWide()
  const sheet = useSessionSheet()
  const game = games[index] ?? games[0]
  const [state, setState] = useState<GuessState>(() => startGuess(game, side, tree.trunk.length, taughtKeys(tree)))
  const [from] = useState(state.ply) // the trunk's end: the moves before it are known, shown muted
  const [tried, setTried] = useState<Tried | null>(null)
  const [reduced] = useState(prefersReducedMotion)

  const turn = guessTurn(state)
  const done = turn === 'done'
  const yourMove = turn === 'you' && state.reveal === null
  const fen = state.fens[state.ply]

  // Board sound (ADR 0016, as Practice's): your correct guess knocks at once; the opponent's move and the master's
  // (after another guess, or Skip) as they land; the game's end sounds "done" once, 350 ms after its last knock.
  const landMs = state.marks[state.ply - 1] === 'guessed' ? 0 : BOARD_SLIDE_MS
  useMoveSound(state.ucis.slice(0, state.ply), { landMs })
  useSoundWhen(done, 'done', { landMs, afterMs: DONE_AFTER_MS })

  // The opponent's move plays itself; after another guess the master's move shows, then plays.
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

  // At the end, Enter is Next game (a button or link in focus keeps the key); before it, S is Skip while Skip can
  // be pressed (ui-ux 4.4), both through the shortcuts' key filter.
  const next = () => onPick((index + 1) % games.length)
  useWindowKey((e) => {
    if (done && e.key === 'Enter') {
      e.preventDefault()
      next()
    } else if (!done && yourMove && isShortcut(e, 's')) {
      e.preventDefault()
      setState(skipGuess)
    }
  })

  /** Your guess (standard UCI, a pawn on the last rank a queen); true if it was the master's move. */
  const guess = (uci: string): boolean => {
    const { state: after, outcome } = guessMove(state, uci)
    if (outcome === 'illegal') return false
    input.deselect()
    setState(after)
    if (outcome === 'correct') return true
    const alsoGood = outcome === 'also-good'
    setTried({ ply: state.ply, san: uciToSan(fen, uci), alsoGood })
    if (!alsoGood) {
      input.flashWrong(uci.slice(2, 4))
      play('wrong', { gain: WRONG_GAIN })
    }
    return false
  }
  const input = useBoardInput({ fen, side, yourMove, onTry: guess })

  // The board's layers, as Practice's (useBoardInput): the last move from the first after the trunk, the piece
  // picked, a wrong guess's flash, on your move the picked (or held) piece's legal moves, a king in check.
  const squareStyles = paintSquares(input.layers(state.ply > from ? state.ucis[state.ply - 1] : null))

  const sans = state.sans.slice(0, state.ply)
  const cells: LineCell[] = sans.map((san, i) => {
    const mark = state.marks[i]
    return {
      san,
      mine: moverAt(i) === side,
      replayed: i < from || mark === 'skipped',
      accent: false,
      slipped: mark === 'missed',
      guessed: goodGuess(mark),
      cue: null,
      note: null,
    }
  })

  const outcome = done ? guessResult(guessCount(state)) : null
  const slip = tried !== null && !done && (state.reveal !== null || state.ply <= tried.ply + 1) ? tried : null
  const reviewAt = useMemo(() => {
    if (!done) return null
    const id = lastTreeNode(tree, state.ucis.slice(0, state.end))
    return id === null || id === 'root' ? null : id
  }, [done, tree, state.ucis, state.end])
  const status =
    outcome !== null
      ? outcome.text
      : state.reveal !== null
        ? state.marks[state.ply] === 'also-good'
          ? 'Also good'
          : 'Not quite'
        : turn === 'you'
          ? 'Your move'
          : `${SIDE_LABEL[opponent]} replies…`
  const heard = turn === 'you' && state.reveal === null ? heardMove(sans, side) : ''

  const list = <GameList games={games} index={index} onPick={onPick} />
  return (
    <div className="practice-shell guess-shell" data-wide={wide || undefined} data-testid="guess-line" data-line={formatLine(sans)}>
      <a className="skip-link" href={`#${PRACTICE_ACTIONS_ID}`} onClick={skipToControls}>
        Skip to controls
      </a>
      {wide && <LinePanel cells={cells} title="Moves" follow />}
      <section className="practice-main">
        <header className="practice-head">
          <div className="practice-head-name">
            <h2 className="practice-line-name" data-testid="guess-title">
              {sheet.phone ? (
                <SheetName open={sheet.open} onOpen={sheet.show} sheetId={sheet.id}>
                  {nameOf(game)}
                </SheetName>
              ) : (
                nameOf(game)
              )}
            </h2>
          </div>
          {!wide && !sheet.phone && (
            <div className="practice-head-end">
              <GamePicker count={games.length} index={index}>
                {list}
              </GamePicker>
              {toggle}
            </div>
          )}
        </header>
        {sheet.open && (
          <SessionSheet id={sheet.id} label="Session" onClose={sheet.hide}>
            {toggle}
            <GameList
              games={games}
              index={index}
              onPick={(i) => {
                sheet.hide()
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
              ...input.options,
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
              <FootResult result={outcome} testId="guess-outcome" />
            ) : slip !== null ? (
              <p className="practice-slip" data-testid="guess-slip">
                {slip.alsoGood ? (
                  <span className="slip-consequence" data-kind="equal">
                    {slip.san} is also good · the game plays another
                  </span>
                ) : (
                  <span className="practice-slip-head">
                    <s data-testid="guess-tried">{slip.san}</s> not quite
                  </span>
                )}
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
              {games.length > 1 ? 'Next game' : 'Again'} <EnterKey />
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
 * its chapters: Escape or a press outside closes it (`usePopover`).
 */
function GamePicker({ count, index, children }: { count: number; index: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  usePopover(open, () => setOpen(false), { wrap: ref, toggle: button, initialFocus: () => ref.current?.querySelector<HTMLButtonElement>('[aria-current="true"]') })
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
