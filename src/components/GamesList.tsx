import { useMemo, useState } from 'react'
import { RESULT_LABEL, SIDE_LABEL, SPEED_LABEL, STAGE_LABEL, formatPercent } from '../analysis/aggregate'
import type { AnalysedGame, ListedGame } from '../analysis/aggregate'
import { SITE_LABEL, gameDate, gameRow, waitingRow } from '../analysis/oneGame'
import type { GameRow } from '../analysis/oneGame'
import { openingById } from '../openings'

/** Rows shown before "Show all {n} games". */
const FIRST_ROWS = 8

/**
 * The games list (game-analysis spec "Games"): one row per game of the selection, newest first, with its date,
 * site and speed, opening as side, result, accuracy, a bar of its stages and its turning point; eight, then
 * "Show all". On a phone each row is a card.
 */
export function GamesList({ games, now, onOpen }: { games: AnalysedGame[]; now: number; onOpen: (game: AnalysedGame) => void }) {
  return <List games={games} toRow={gameRow} now={now} onOpen={onOpen} />
}

/**
 * The same list while the analysis rows are still being read (fast-sync spec "Games before analysis"): each
 * game's own facts, the analysis's cells blank, and no game opens yet.
 */
export function WaitingGamesList({ games, now }: { games: ListedGame[]; now: number }) {
  return <List games={games} toRow={waitingRow} now={now} />
}

function List<T extends ListedGame>({ games, toRow, now, onOpen }: { games: T[]; toRow: (game: T) => GameRow; now: number; onOpen?: (game: T) => void }) {
  const [all, setAll] = useState(false)
  const shown = useMemo(() => (all ? games : games.slice(0, FIRST_ROWS)), [games, all])
  const rows = useMemo(() => shown.map(toRow), [shown, toRow])
  return (
    <section className="games-list-section" aria-labelledby="games-list-title" data-testid="games-list" data-waiting={onOpen ? undefined : ''}>
      <h2 id="games-list-title">Games</h2>
      <div className="games-card games-list">
        <div className="games-list-head" aria-hidden="true">
          <span>Date</span>
          <span>Opening</span>
          <span>Result</span>
          <span>Accuracy</span>
          <span>Stages</span>
          <span>Turning point</span>
        </div>
        <ol className="games-list-rows">
          {rows.map((r, i) => (
            <li key={r.id}>
              <GameRowButton row={r} now={now} onClick={onOpen && (() => onOpen(shown[i]))} />
            </li>
          ))}
        </ol>
        {games.length > FIRST_ROWS && !all && (
          <button type="button" className="btn-secondary games-list-more" data-testid="games-show-all" onClick={() => setAll(true)}>
            Show all {games.length} games
          </button>
        )}
      </div>
    </section>
  )
}

function GameRowButton({ row, now, onClick }: { row: GameRow; now: number; onClick?: () => void }) {
  const opening = openingById(row.openingId)
  return (
    <button type="button" className="game-row" data-testid="game-row" data-id={row.id} disabled={!onClick} onClick={onClick}>
      <span className="game-row-date" data-testid="game-row-date">
        {gameDate(row.playedAt, now)} · {SITE_LABEL[row.site]}
        {row.speed && ` · ${SPEED_LABEL[row.speed]}`}
      </span>
      <span className="game-row-opening" data-testid="game-row-opening">
        {opening?.name ?? row.openingId} <span className="game-row-muted">as {SIDE_LABEL[row.side]}</span>
      </span>
      <span className="game-row-result" data-result={row.result} data-testid="game-row-result">
        {RESULT_LABEL[row.result]}
      </span>
      <span className="game-row-accuracy" data-testid="game-row-accuracy">
        {formatPercent(row.accuracy)}
      </span>
      <span className="game-stage-bar" data-testid="game-row-stages" aria-label={row.stages.map((s) => STAGE_LABEL[s.stage]).join(', ')} role="img">
        {row.stages.map((s) => (
          <span key={s.stage} data-stage={s.stage} style={{ flexGrow: s.share }} />
        ))}
      </span>
      <span className="game-row-turn" data-testid="game-row-turn">
        {row.turningPoint ?? '–'}
      </span>
    </button>
  )
}
