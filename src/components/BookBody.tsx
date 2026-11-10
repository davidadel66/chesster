import { useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import type { CSSProperties } from 'react'
import { SIDE_LABEL, formatPawns, formatPercent } from '../analysis/aggregate'
import type { AnalysedGame } from '../analysis/aggregate'
import { afterBookCurve, bookExits, dumbbell, habitAndMore, hotspotMeta, hotspotTitle, hotspots, openingRows } from '../analysis/book'
import type { Hotspot } from '../analysis/book'
import { gameDrill } from '../analysis/oneGame'
import { openingById } from '../openings'
import { learnHash } from '../route'
import { playUci } from '../tree/format'
import { AfterBookCurve, BookExitsChart, Dumbbell } from './BookCharts'
import { BoardPair } from './GameDialog'
import { Board } from './StudyBoard'

const LAST_MOVE: CSSProperties = { background: 'var(--last-move)' }
const openingName = (id: string) => openingById(id)?.name ?? id

interface BookBodyProps {
  /** The selection's analysed games, newest first. */
  games: AnalysedGame[]
  /** Opens one game at a move (the page's game dialog). */
  onShowGame: (id: string, ply: number) => void
}

/**
 * The Book & after book body (game-analysis spec "The page", prototype variant B plus variant A's dumbbell): your
 * openings to pick from, the chosen one's numbers, its costliest habit with the boards, who leaves its book, your
 * first moves on your own against your other openings, its next hotspots, and the eval from the book to the
 * middlegame per opening.
 */
export function BookBody({ games, onShowGame }: BookBodyProps) {
  const rows = useMemo(() => openingRows(games), [games])
  const curve = useMemo(() => afterBookCurve(games), [games])
  const bells = useMemo(() => dumbbell(games), [games])
  const [picked, setPicked] = useState<string | null>(null)
  const row = rows.find((r) => r.openingId === picked) ?? rows[0]
  const chosen = useMemo(() => games.filter((g) => g.game.openingId === row?.openingId), [games, row?.openingId])
  const { habit, more } = useMemo(() => habitAndMore(hotspots(chosen)), [chosen])
  const exits = useMemo(() => bookExits(chosen), [chosen])
  if (!row) return null

  const show = (h: Hotspot) => onShowGame(h.game, h.ply)
  const practise = (h: Hotspot) => learnHash(h.openingId, h.exit ?? undefined, 'practice')
  return (
    <div className="book-body" data-testid="book-body">
      <nav className="book-openings" aria-label="Openings">
        {rows.map((r) => (
          <button
            key={r.openingId}
            type="button"
            className="book-opening"
            aria-pressed={r.openingId === row.openingId}
            data-testid="book-opening"
            data-opening={r.openingId}
            onClick={() => setPicked(r.openingId)}
          >
            <span className="book-opening-name">
              {openingName(r.openingId)} <span className="book-muted">as {SIDE_LABEL[r.side]}</span>
            </span>
            <span className="book-opening-stats">
              <span>{r.games} games</span>
              <span>{formatPercent(r.score)}</span>
              <span>{formatPercent(r.accuracyAfterBook)} after book</span>
            </span>
          </button>
        ))}
      </nav>
      <div className="book-main">
        <dl className="book-tiles" data-testid="book-tiles">
          <div>
            <dt>Score</dt>
            <dd data-testid="book-score">{formatPercent(row.score)}</dd>
            <span className="book-muted">{row.games} games</span>
          </div>
          <div>
            <dt>Book depth</dt>
            <dd data-testid="book-depth">{row.bookMoves.toFixed(1)} moves</dd>
            <span className="book-muted">you left first {formatPercent(row.youLeft)}</span>
          </div>
          <div>
            <dt>After book → middlegame</dt>
            <dd data-testid="book-eval">
              {formatPawns(row.exitEval)} → {formatPawns(row.middlegameEval)}
            </dd>
          </div>
          <div>
            <dt>Accuracy after book</dt>
            <dd data-testid="book-accuracy">{formatPercent(row.accuracyAfterBook)}</dd>
          </div>
        </dl>
        {habit && <Habit habit={habit} games={chosen} total={row.games} onShow={show} practise={practise(habit)} />}
        <div className="book-grid">
          <section className="games-card book-card" aria-labelledby="book-exits-title">
            <h3 id="book-exits-title">Who leaves the book</h3>
            <BookExitsChart bins={exits} />
          </section>
          <section className="games-card book-card" aria-labelledby="book-curve-title">
            <h3 id="book-curve-title">Your first moves on your own</h3>
            <AfterBookCurve series={curve} focus={row.openingId} />
          </section>
        </div>
        {more.length > 0 && (
          <section className="games-card book-card" aria-labelledby="book-more-title" data-testid="book-more">
            <h3 id="book-more-title">More hotspots</h3>
            <div className="book-hotspots">
              {more.map((h) => (
                <HotspotCard key={h.key} hotspot={h} games={chosen} total={row.games} onShow={show} practise={practise(h)} />
              ))}
            </div>
          </section>
        )}
        {bells.length > 0 && (
          <section className="games-card book-card" aria-labelledby="book-dumbbell-title">
            <h3 id="book-dumbbell-title">After the book → middlegame</h3>
            <Dumbbell rows={bells} focus={row.openingId} onPick={setPicked} />
          </section>
        )}
      </div>
    </div>
  )
}

interface HotspotProps {
  /** The chosen opening's games (the hotspot's newest game among them). */
  games: AnalysedGame[]
  total: number
  onShow: (h: Hotspot) => void
  practise: string
}

/** The costliest habit: what you play and what was best, how often and what it costs, and the two boards. */
function Habit({ habit, games, total, onShow, practise }: HotspotProps & { habit: Hotspot }) {
  const move = useMemo(() => {
    const game = games.find((g) => g.id === habit.game)
    return game ? gameDrill(game).moves[habit.ply] : null
  }, [games, habit])
  return (
    <section className="games-card book-habit" aria-labelledby="book-habit-title" data-testid="book-habit">
      <div className="book-habit-text">
        <h3 id="book-habit-title">Your costliest habit</h3>
        <p className="book-habit-move" data-testid="book-habit-move">
          {hotspotTitle(habit)}
        </p>
        <p className="book-habit-meta" data-testid="book-habit-meta">
          {hotspotMeta(habit, total)}
        </p>
        <div className="book-actions">
          <button type="button" className="btn-secondary" data-testid="book-habit-show" onClick={() => onShow(habit)}>
            Show game
          </button>
          <a className="btn-primary" href={practise} data-testid="book-habit-practise">
            Practise this line
          </a>
        </div>
      </div>
      {move && <BoardPair move={move} orientation={games[0].game.side} idPrefix="habit" />}
    </section>
  )
}

/** One of the next hotspots: the position after the move, its words, Show game and Practise. */
function HotspotCard({ hotspot: h, games, total, onShow, practise }: HotspotProps & { hotspot: Hotspot }) {
  const game = games.find((g) => g.id === h.game)
  const board = useMemo(() => {
    if (!game?.game.moves) return null
    const chess = new Chess()
    for (const uci of game.game.moves.slice(0, h.ply + 1)) playUci(chess, uci)
    const uci = game.game.moves[h.ply]
    return { fen: chess.fen(), squares: { [uci.slice(0, 2)]: LAST_MOVE, [uci.slice(2, 4)]: LAST_MOVE } }
  }, [game, h.ply])
  return (
    <article className="book-hotspot" data-testid="book-hotspot">
      {board && game && (
        <div className="book-hotspot-board">
          <Board fen={board.fen} orientation={game.game.side} options={{ id: `hotspot-${h.game}-${h.ply}`, allowDragging: false, squareStyles: board.squares, showNotation: false }} />
        </div>
      )}
      <div className="book-hotspot-text">
        <p className="book-hotspot-move">{hotspotTitle(h)}</p>
        <p className="book-hotspot-meta">{hotspotMeta(h, total)}</p>
        <div className="book-actions">
          <button type="button" className="btn-secondary" onClick={() => onShow(h)}>
            Show game
          </button>
          <a className="btn-primary" href={practise}>
            Practise
          </a>
        </div>
      </div>
    </article>
  )
}
