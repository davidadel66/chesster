import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { RefObject } from 'react'
import { loadOpening } from '../data/registry'
import type { OpeningData } from '../data/registry'
import { replay } from '../game/score'
import type { ReviewFocus } from '../games/review'
import type { OpeningConfig } from '../openings'
import type { GameSummary } from '../progress/progress'
import { moveKey } from '../tree/annotations'
import { lineMoves, moveLabel } from '../tree/format'
import { learnHash } from '../route'
import { MiniBoard } from './MiniBoard'
import { MoveNote } from './MoveNote'
import { MoveRows } from './MoveRows'

const BOARD = 240
/** App.css's breakpoint for the popup: at or below it the popup fills the screen and stacks the moves under the board. */
const PHONE = '(max-width: 760px)'

const subscribePhone = (l: () => void) => {
  const mq = matchMedia(PHONE)
  mq.addEventListener('change', l)
  return () => mq.removeEventListener('change', l)
}
/**
 * The mini boards' size: 240 beside the moves; on a phone, the width of the column it sits in (measured, so
 * the popup's padding and scrollbar are already out of it), in whole squares, between 160 and 480.
 */
function useBoardSize(column: RefObject<HTMLElement | null>): number {
  const phone = useSyncExternalStore(subscribePhone, () => matchMedia(PHONE).matches)
  const [width, setWidth] = useState<number | null>(null)
  useEffect(() => {
    const el = column.current
    if (!el) return
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [column])
  if (!phone || width === null) return BOARD
  return Math.max(160, Math.min(480, Math.floor(width / 8) * 8))
}

interface GameReviewProps {
  opening: OpeningConfig
  hotspot: ReviewFocus
  games: { id: string; game: GameSummary }[] // the games at this focus, newest first
  onClose: () => void
}

/** Where to open a game: Lichess by its id, Chess.com by the number in ours; bot games have no page. */
function gameUrl(id: string, game: GameSummary): string | null {
  if (game.source === 'lichess') return `https://lichess.org/${id}`
  if (game.source === 'chesscom') return `https://www.chess.com/game/live/${id.replace(/^chesscom-/, '')}`
  return null
}

const dateOf = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
const RESULT = { win: 'won', draw: 'drew', loss: 'lost' } as const

/**
 * The game review popup (gamification 07): at a hotspot, the game as it went beside the line as it should have
 * gone, each on a mini board you can step through its moves, with the taught move's note. Loads the opening's
 * data when opened; a native dialog (Escape closes it).
 */
export function GameReview({ opening, hotspot, games, onClose }: GameReviewProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [data, setData] = useState<OpeningData | null>(null)
  const [gameIndex, setGameIndex] = useState(0)
  const [gameCursor, setGameCursor] = useState(hotspot.atPly + 1) // plies on the board: after the move you played
  const [lineCursor, setLineCursor] = useState(hotspot.atPly + 1) // after the taught move
  const current = games[Math.min(gameIndex, games.length - 1)] ?? null
  const columns = useRef<HTMLDivElement>(null)
  const board = useBoardSize(columns)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
  }, [])
  useEffect(() => {
    let live = true
    loadOpening(opening.id).then((d) => {
      if (live) setData(d)
    })
    return () => {
      live = false
    }
  }, [opening.id])

  // The game: its moves (when the record has them) and the position at the cursor.
  const gameMoves = current?.game.moves ?? null
  const game = gameMoves ? replay(gameMoves.slice(0, Math.min(gameCursor, gameMoves.length))) : null
  const gameSans = gameMoves ? replay(gameMoves).sans : []
  const gameLast = gameMoves && gameCursor > 0 ? gameMoves[Math.min(gameCursor, gameMoves.length) - 1] : null

  // The line: from the start to the hotspot's node, then its main line on to a leaf.
  let line: { san: string; uci: string; fen: string }[] = []
  let note: string | undefined
  if (data && hotspot.nodeId !== null) {
    const band = data.tree.bands.find((b) => b.bandId === hotspot.bandId)
    if (band && Object.hasOwn(band.nodes, hotspot.nodeId)) {
      let id = hotspot.nodeId
      while (band.nodes[id].children.length > 0) id = band.nodes[id].children[0]
      line = lineMoves(data.tree, band, id)
      const taught = line[hotspot.atPly]
      if (taught) {
        const before = hotspot.atPly === 0 ? replay([]).fen : line[hotspot.atPly - 1].fen
        note = data.notes.notes[moveKey(before, taught.uci)]
      }
    }
  }
  const lineUcis = line.map((m) => m.uci)
  const lineAt = replay(lineUcis.slice(0, Math.min(lineCursor, lineUcis.length)))
  const lineLast = lineCursor > 0 && line.length > 0 ? lineUcis[Math.min(lineCursor, lineUcis.length) - 1] : null
  const url = current ? gameUrl(current.id, current.game) : null
  const lineMoveAt = line[hotspot.atPly]
  const taughtLabel = hotspot.taughtSan !== null ? moveLabel(hotspot.atPly, hotspot.taughtSan) : lineMoveAt ? moveLabel(hotspot.atPly, lineMoveAt.san) : null
  const youLeft = hotspot.taughtSan !== null
  let title: string
  // The game shown, not the hotspot's games together: what was played in it (the focus's move when it has none).
  const playedHere = current?.game.playedSan ?? hotspot.playedSans[0] ?? '…'
  if (youLeft && taughtLabel) title = `Instead of ${taughtLabel} you played ${playedHere}`
  else if (hotspot.leftFirst === 'opponent') title = `The opponent left the book with ${moveLabel(hotspot.atPly, playedHere)}`
  else title = `You stayed in book to move ${Math.floor(hotspot.atPly / 2) + 1}`
  const squares = (uci: string | null): readonly [string, string] | undefined =>
    uci ? ([uci.slice(0, 2), uci.slice(2, 4)] as const) : undefined

  return (
    <dialog ref={ref} className="review-dialog" data-testid="game-review" onClose={onClose} aria-labelledby="review-title">
      <header className="review-head">
        <div>
          <div className="micro-label">{opening.name}</div>
          <h2 id="review-title">{title}</h2>
        </div>
        <button type="button" className="btn-secondary" data-testid="review-close" onClick={() => ref.current?.close()}>
          Close
        </button>
      </header>
      <div className="review-columns" ref={columns}>
        <section className="review-col" aria-label="What happened">
          <div className="review-col-head">
            <h3>What happened</h3>
            {games.length > 1 && (
              <div className="review-picker">
                <button type="button" aria-label="Previous game" disabled={gameIndex === 0} onClick={() => setGameIndex((i) => i - 1)}>
                  ‹
                </button>
                <span data-testid="review-game-no">
                  Game {gameIndex + 1} of {games.length}
                </span>
                <button type="button" aria-label="Next game" disabled={gameIndex >= games.length - 1} onClick={() => setGameIndex((i) => i + 1)}>
                  ›
                </button>
              </div>
            )}
          </div>
          {current && (
            <p className="review-caption" data-testid="review-game-caption">
              {dateOf(current.game.playedAt)} · you {RESULT[current.game.result]}
              {url && (
                <>
                  {' · '}
                  <a href={url} target="_blank" rel="noreferrer" data-testid="review-game-link">
                    open the game
                  </a>
                </>
              )}
            </p>
          )}
          {game ? (
            <>
              <div className="review-body">
                <MiniBoard fen={game.fen} size={board} orientation={opening.learner} lastMove={squares(gameLast)} />
                <ol className="move-rows review-moves" data-testid="review-game-moves">
                <MoveRows
                  sans={gameSans}
                  renderMove={(i, san) => (
                    <button
                      type="button"
                      className="move-cell"
                      data-role={i === hotspot.atPly ? (youLeft ? 'played' : 'left') : undefined}
                      aria-current={i === gameCursor - 1 ? 'step' : undefined}
                      onClick={() => setGameCursor(i + 1)}
                    >
                      {san}
                    </button>
                  )}
                />
                </ol>
              </div>
            </>
          ) : (
            <p className="review-caption" data-testid="review-no-moves">
              This game was imported before moves were kept. Forget and import again to see it here.
            </p>
          )}
        </section>
        <section className="review-col" aria-label="How it should go">
          <div className="review-col-head">
            <h3>How it should go</h3>
            <a href={learnHash(opening.id, hotspot.nodeId === null ? undefined : { node: hotspot.nodeId, band: hotspot.bandId }, 'practice')} className="btn-primary review-practise" data-testid="review-practise">
              Practise this line
            </a>
          </div>
          <p className="review-caption">
            {youLeft && taughtLabel
              ? `The tree teaches ${taughtLabel} here; this is its main line on from there.`
              : 'The line as the tree has it, on to the end of its main line.'}
          </p>
          {line.length > 0 ? (
            <>
              <div className="review-body">
                <MiniBoard fen={lineAt.fen} size={board} orientation={opening.learner} lastMove={squares(lineLast)} />
                <ol className="move-rows review-moves" data-testid="review-line-moves">
                <MoveRows
                  sans={line.map((m) => m.san)}
                  renderMove={(i, san) => (
                    <button
                      type="button"
                      className="move-cell"
                      data-role={youLeft && i === hotspot.atPly ? 'taught' : undefined}
                      aria-current={i === lineCursor - 1 ? 'step' : undefined}
                      onClick={() => setLineCursor(i + 1)}
                    >
                      {san}
                    </button>
                  )}
                />
                </ol>
              </div>
              {taughtLabel && <MoveNote label={taughtLabel} note={note} className="review-note" />}
            </>
          ) : (
            <p className="review-caption">{data ? 'This line is no longer in the tree.' : 'Loading the line…'}</p>
          )}
        </section>
      </div>
    </dialog>
  )
}
