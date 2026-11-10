# 04: The stage-first Games page: filters, headline and the stage strip

Status: ready-for-agent

Blocked by: 03

## Spec

`.scratch/game-analysis/spec.md` ("Aggregations", "The page", "Minimal text", "States", "Phone").

## What to build

`#/games` becomes the stage-first page over your analysed games, replacing today's report (`GamesDashboard`, its charts and `src/games/dashboard.ts` retire; the hotspot popup `GameReview` goes too, its replacement comes in ticket 05). Top to bottom: the filters (30 days / 3 months / 1 year, side, opening, site, time control; kept in the URL), the headline (accuracy after book, score with W–D–L, games, the one-sentence insight by the spec's templates), and the stage strip (four tabs as wide as their average length, eval change a game and accuracy; Book + After book selected by default; clicking a stage focuses it; a stage under 5 games shows "–" and its count). Below it, for now, the focused stage's title only. The states: nothing analysed yet ("Analysing your games · N of M"), partly analysed ("Analysed N of M"), engine unavailable, and today's signed-out / no-site / loading / error states. Minimal text throughout; 390px layout (strip as a 2×2 grid). Demoable on real analysed data from ticket 03.

## Acceptance criteria

- [ ] Pure aggregations with tests: filtering, `headline`, the insight templates (including "Not enough analysed games yet" and "You gain in every stage after the book"), `stageRows` (games reached, accuracy, eval change, average length, per-100 counts).
- [ ] The page renders the filters, headline and strip from seeded games + rows (built in Node by `e2e/fakes/analysis.ts` with the real `deriveAnalysis`); filters change the numbers and survive a reload via the URL; clicking Middlegame selects it, clicking After book selects Book + After book.
- [ ] Too-few: a stage under 5 games shows "–"; the counts and states above each have an e2e test.
- [ ] No description lines under titles anywhere on the page (an e2e check on the section structure).
- [ ] 390px: one column, the strip a 2×2 grid, no horizontal page scroll (e2e at 390 wide).
- [ ] The old report's e2e tests are removed or rewritten; new colour tokens on `:root` with the dark-mode guard; full check green.

## Files likely touched

New `src/analysis/aggregate.ts` (+ test), `src/components/GamesPage.tsx`, new page components (filters, headline, strip), `src/App.css`, `src/route.ts` (query on `#/games`), `e2e/fakes/analysis.ts`, `e2e/games.spec.ts`; removed `src/components/GamesDashboard.tsx`, `src/components/GameReview.tsx`, `src/games/dashboard.ts`, `src/games/review.ts`.
