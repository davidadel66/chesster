import { useMemo, useState } from 'react'
import { analysedGames, filterGames, filtersQuery, focusOf, formatPercent, headline, listedGames, parseFilters, stageRows } from '../analysis/aggregate'
import type { AnalysedGame, GamesFilters, StageFocus } from '../analysis/aggregate'
import type { AnalysisRow } from '../analysis/queue'
import { OPENINGS } from '../openings'
import type { GameSummary } from '../progress/progress'
import { gamesHash } from '../route'
import { openPly } from '../analysis/oneGame'
import { AnalysisProgress } from './AnalysisProgress'
import type { AnalysisProgressProps } from './AnalysisProgress'
import { BookBody } from './BookBody'
import { GameDialog } from './GameDialog'
import { GamesFilterBar } from './GamesFilterBar'
import { GamesList } from './GamesList'
import { GamesSkeleton } from './GamesSkeleton'
import { StageStrip } from './StageStrip'
import { LaterStage } from './StageViews'

interface GamesAnalysisProps {
  /** The account's games. */
  games: Record<string, GameSummary>
  /** Their analyses, as the page shows them (the queue's new rows folded in a few at a time); null while they are still being read. */
  rows: Record<string, AnalysisRow> | null
  /** The analysis's progress right now: the bar while games wait. */
  progress: AnalysisProgressProps
  /** The filters' query from the hash (`#/games?…`). */
  query: string
}

const PANEL_TITLE: Record<StageFocus, string> = { opening: 'Book & after book', middlegame: 'Middlegame', endgame: 'Endgame' }

/**
 * The stage-first Games page over your analysed games (game-analysis spec "The page", prototype variant B):
 * the filters (kept in the URL), the analysis's progress while games wait, the headline, the stage strip, then the
 * focused stage. With nothing analysed yet, the page's shape as shimmering placeholders under the progress.
 * While the analysis rows are still being read (`rows` null): the filters, the placeholders and the games
 * themselves, with no count of analysed games. The list is every game of the selection throughout; a game not
 * analysed yet shows its own facts only, so nothing leaves the list when the rows land.
 */
export function GamesAnalysis({ games, rows, progress, query }: GamesAnalysisProps) {
  const waiting = rows === null
  const filters = useMemo(() => parseFilters(query), [query])
  const [focus, setFocus] = useState<StageFocus>('opening')
  // The one game open, at a move: the list opens it at your first graded move in the focused stage; the stage
  // bodies' Show game (tickets 06, 07) open it at their move through `showGame`. The game is kept as opened, so
  // a row the queue replaces meanwhile neither closes the dialog nor brings it back later.
  const [open, setOpen] = useState<{ game: AnalysedGame; ply: number | null } | null>(null)
  const all = useMemo(() => (rows === null ? [] : analysedGames(games, rows)), [games, rows])
  const [now] = useState(() => Date.now()) // the time range runs back from when the page opened
  const selected = useMemo(() => filterGames(all, filters, now), [all, filters, now])
  // The list is over every game of the selection: the analysed ones, and the others with their own facts only.
  const everyGame = useMemo(() => listedGames(games), [games])
  const listed = useMemo(() => {
    const analysed = new Map(selected.map((g) => [g.id, g]))
    return filterGames(everyGame, filters, now).map((g) => analysed.get(g.id) ?? g)
  }, [everyGame, selected, filters, now])
  const openings = useMemo(() => {
    const ids = new Set(everyGame.map((g) => g.game.openingId))
    return OPENINGS.map((o) => o.id).filter((id) => ids.has(id))
  }, [everyGame])
  // A filter change replaces the hash (no history entry); the route re-renders the page with the new query.
  const setFilters = (next: GamesFilters) => location.replace(gamesHash(filtersQuery(next)))
  const showGame = (id: string, ply: number | null) => {
    const game = all.find((g) => g.id === id)
    if (game) setOpen({ game, ply })
  }
  const list = <GamesList key={query} games={listed} now={now} onOpen={(g) => showGame(g.id, openPly(g, focus))} />

  // The second child of the page in both of its shapes below, so React keeps the one bar (and its state) as the
  // first games land, and it eases forward instead of starting over.
  const progressRow = <AnalysisProgress {...progress} />

  if (all.length === 0) {
    const nothing = progress.total === 0 && progress.status !== 'unavailable'
    return (
      <div className="games-analysis-page" aria-busy={waiting || undefined}>
        <GamesFilterBar filters={filters} openings={openings} onChange={setFilters} />
        {waiting ? null : nothing ? (
          <p className="games-analysis" role="status" data-testid="games-analysis">
            No games to analyse yet
          </p>
        ) : (
          progressRow
        )}
        {(waiting || (!nothing && progress.status !== 'unavailable' && progress.status !== 'done' && progress.status !== 'failed')) && <GamesSkeleton />}
        {listed.length > 0 && list}
      </div>
    )
  }

  const stages = stageRows(selected)
  const h = headline(selected, stages)
  const focused = stages.filter((r) => focusOf(r.stage) === focus)
  return (
    <div className="games-analysis-page">
      <GamesFilterBar filters={filters} openings={openings} onChange={setFilters} />
      {progressRow}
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
      {list}
      {open && <GameDialog key={`${open.game.id}:${open.ply}`} game={open.game} ply={open.ply} now={now} onClose={() => setOpen(null)} />}
    </div>
  )
}
