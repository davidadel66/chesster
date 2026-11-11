import { useMemo, useState } from 'react'
import { analysedGames, filterGames, filtersQuery, focusOf, formatPercent, headline, parseFilters, stageRows } from '../analysis/aggregate'
import type { AnalysedGame, GamesFilters, StageFocus } from '../analysis/aggregate'
import type { AnalysisRow } from '../analysis/queue'
import { OPENINGS } from '../openings'
import type { GameSummary } from '../progress/progress'
import { gamesHash } from '../route'
import { openPly } from '../analysis/oneGame'
import { BookBody } from './BookBody'
import { GameDialog } from './GameDialog'
import { GamesFilterBar } from './GamesFilterBar'
import { GamesList } from './GamesList'
import { StageStrip } from './StageStrip'
import { LaterStage } from './StageViews'

interface GamesAnalysisProps {
  /** The account's games. */
  games: Record<string, GameSummary>
  /** Their analyses, as the page shows them (the queue's new rows folded in a few at a time). */
  rows: Record<string, AnalysisRow>
  /** The analysis count right now: "Analysed N of M" while games wait. */
  count: { done: number; total: number }
  /** The engine can't load in this browser. */
  unavailable: boolean
  /** The filters' query from the hash (`#/games?…`). */
  query: string
}

const PANEL_TITLE: Record<StageFocus, string> = { opening: 'Book & after book', middlegame: 'Middlegame', endgame: 'Endgame' }

/**
 * The stage-first Games page over your analysed games (game-analysis spec "The page", prototype variant B):
 * the filters (kept in the URL), the headline, the stage strip, then the focused stage. With nothing analysed
 * yet, the filters and the count only.
 */
export function GamesAnalysis({ games, rows, count, unavailable, query }: GamesAnalysisProps) {
  const filters = useMemo(() => parseFilters(query), [query])
  const [focus, setFocus] = useState<StageFocus>('opening')
  // The one game open, at a move: the list opens it at your first graded move in the focused stage; the stage
  // bodies' Show game (tickets 06, 07) open it at their move through `showGame`. The game is kept as opened, so
  // a row the queue replaces meanwhile neither closes the dialog nor brings it back later.
  const [open, setOpen] = useState<{ game: AnalysedGame; ply: number | null } | null>(null)
  const all = useMemo(() => analysedGames(games, rows), [games, rows])
  const [now] = useState(() => Date.now()) // the time range runs back from when the page opened
  const selected = useMemo(() => filterGames(all, filters, now), [all, filters, now])
  const openings = useMemo(() => {
    const ids = new Set(all.map((g) => g.game.openingId))
    return OPENINGS.map((o) => o.id).filter((id) => ids.has(id))
  }, [all])
  // A filter change replaces the hash (no history entry); the route re-renders the page with the new query.
  const setFilters = (next: GamesFilters) => location.replace(gamesHash(filtersQuery(next)))

  const countText = unavailable ? 'Analysis isn’t available in this browser' : count.done < count.total ? `Analysed ${count.done} of ${count.total}` : null

  if (all.length === 0) {
    return (
      <div className="games-analysis-page">
        <GamesFilterBar filters={filters} openings={openings} onChange={setFilters} />
        <section className="games-card games-analysing" data-testid="games-analysing">
          <p className="games-state-title" role="status" data-testid="games-analysis">
            {unavailable ? countText : count.total === 0 ? 'No games to analyse yet' : `Analysing your games · ${count.done} of ${count.total}`}
          </p>
        </section>
      </div>
    )
  }

  const showGame = (id: string, ply: number | null) => {
    const game = all.find((g) => g.id === id)
    if (game) setOpen({ game, ply })
  }
  const stages = stageRows(selected)
  const h = headline(selected, stages)
  const focused = stages.filter((r) => focusOf(r.stage) === focus)
  return (
    <div className="games-analysis-page">
      <GamesFilterBar filters={filters} openings={openings} onChange={setFilters}>
        {countText && (
          <p className="games-analysis" role="status" data-testid="games-analysis">
            {countText}
          </p>
        )}
      </GamesFilterBar>
      <section className="games-headline" aria-label="Headline" data-testid="games-headline">
        <dl className="games-kpis-row">
          <div>
            <dt>Accuracy after book</dt>
            <dd data-testid="headline-accuracy">{formatPercent(h.accuracyAfterBook)}</dd>
          </div>
          <div>
            <dt>Score</dt>
            <dd data-testid="headline-score">{formatPercent(h.score)}</dd>
            <dd className="games-kpi-wdl" data-testid="headline-wdl">
              {h.wins}–{h.draws}–{h.losses}
            </dd>
          </div>
          <div>
            <dt>Games</dt>
            <dd data-testid="headline-games">{h.games}</dd>
          </div>
        </dl>
        <p className="games-insight" data-testid="headline-insight">
          {h.insight}
        </p>
      </section>
      <StageStrip rows={stages} focus={focus} onFocus={setFocus} />
      <section className="games-stage-panel" role="tabpanel" id="stage-panel" aria-labelledby={`stage-tab-${focused[0].stage}`} data-testid="stage-panel">
        <h2>{PANEL_TITLE[focus]}</h2>
        {!focused.some((r) => r.enough) && <p className="games-stage-few">Not enough games yet</p>}
        {focus === 'opening' && focused.some((r) => r.enough) && <BookBody key={query} games={selected} onShowGame={showGame} />}
        {focus !== 'opening' && focused[0].enough && <LaterStage stage={focus} rows={stages} games={selected} now={now} onShow={showGame} />}
      </section>
      <GamesList key={query} games={selected} now={now} onOpen={(g) => showGame(g.id, openPly(g, focus))} />
      {open && <GameDialog key={`${open.game.id}:${open.ply}`} game={open.game} ply={open.ply} now={now} onClose={() => setOpen(null)} />}
    </div>
  )
}
