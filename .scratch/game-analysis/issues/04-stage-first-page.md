# 04: The stage-first Games page: filters, headline and the stage strip

Status: ready-for-human (built on `ga/04-stage-first-page`; left for a human: merge, and a look at the page on real analysed data)

Blocked by: 03

## Spec

`.scratch/game-analysis/spec.md` ("Aggregations", "The page", "Minimal text", "States", "Phone").

## What to build

`#/games` becomes the stage-first page over your analysed games, replacing today's report (`GamesDashboard`, its charts and `src/games/dashboard.ts` retire; the hotspot popup `GameReview` goes too, its replacement comes in ticket 05). Top to bottom: the filters (30 days / 3 months / 1 year, side, opening, site, time control; kept in the URL), the headline (accuracy after book, score with W–D–L, games, the one-sentence insight by the spec's templates), and the stage strip (four tabs as wide as their average length, eval change a game and accuracy; Book + After book selected by default; clicking a stage focuses it; a stage under 5 games shows "–" and its count). Below it, for now, the focused stage's title only. The states: nothing analysed yet ("Analysing your games · N of M"), partly analysed ("Analysed N of M"), engine unavailable, and today's signed-out / no-site / loading / error states. Minimal text throughout; 390px layout (strip as a 2×2 grid). Demoable on real analysed data from ticket 03.

## Acceptance criteria

- [x] Pure aggregations with tests: filtering, `headline`, the insight templates (including "Not enough analysed games yet" and "You gain in every stage after the book"), `stageRows` (games reached, accuracy, eval change, average length, per-100 counts).
- [x] The page renders the filters, headline and strip from seeded games + rows (built in Node by `e2e/fakes/analysis.ts` with the real `deriveAnalysis`); filters change the numbers and survive a reload via the URL; clicking Middlegame selects it, clicking After book selects Book + After book.
- [x] Too-few: a stage under 5 games shows "–"; the counts and states above each have an e2e test.
- [x] No description lines under titles anywhere on the page (an e2e check on the section structure).
- [x] 390px: one column, the strip a 2×2 grid, no horizontal page scroll (e2e at 390 wide).
- [x] The old report's e2e tests are removed or rewritten; new colour tokens on `:root` with the dark-mode guard; full check green.

## Files likely touched

New `src/analysis/aggregate.ts` (+ test), `src/components/GamesPage.tsx`, new page components (filters, headline, strip), `src/App.css`, `src/route.ts` (query on `#/games`), `e2e/fakes/analysis.ts`, `e2e/games.spec.ts`; removed `src/components/GamesDashboard.tsx`, `src/components/GameReview.tsx`, `src/games/dashboard.ts`, `src/games/review.ts`.

## Comments

### As built (2026-11-10, agent)

- `src/analysis/aggregate.ts` (+ test): the filters and their query (`parseFilters`, `filtersQuery`), `analysedGames` (games joined with rows that fit, bot games out), `filterGames`, `headline`, `insight`, `stageRows`, `stageMeta`, the labels and formats, and `foldDue` (the page takes the queue's rows at once, then every 3 rows or 10 s, or when it stops).
- `#/games?…`: `route.ts` keeps the query; a filter change is `location.replace` of the hash, re-rendered without a view transition or a scroll to the top.
- The page reads the rows itself with the games (paged), and folds the queue's in on top; "Analysed N of M" is the live `workList` count, beside the filters.
- `GamesFilterBar`, `StageStrip` (a tablist with ←/→), `GamesAnalysis`; `GamesDashboard`, `GameReview`, `src/games/dashboard.ts` and `src/games/review.ts` are gone with their CSS and tests; the page no longer shows the browser's bot games (signed out it is the prompt only).
- The strip leads with the eval change a game (Book: "to move {n}") and puts the accuracy beside it, per the owner's headline-metric decision (decisions.md).
- The app has no dark theme, so the four stage tokens sit on `:root` alone.
- Reviews (Standards, Spec, correctness): fixed the strip's emphasis, the fold counting the rows already shown, a failed rows read failing the games, the older queue row winning over a reload's newer one, a filter change during a pending view transition, a link's opening against its side, "Analysing · 0 of 0", the insight's gain test on a string, the memoized joins, the option lists shared with the parser, `gamesView`'s `analysis` flag. Kept: the fold's timer effect (a buffer, not a state reset), stale-but-fitting rows shown, the frozen `now`, the Standards split of `aggregate.ts`.
