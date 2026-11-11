# Spec: Game analysis: every move of your games graded by the engine, and a stage-first Games page

Status: approved design (David, 2026-11-10; prototype variant B, branch `prototype/analytics` at 2b0747e); tickets 01–07 in `issues/`. Decisions: [decisions.md](decisions.md). ADR: `docs/adr/0005-game-analysis-in-the-browser.md`. Replaces the report of the profiles spec ("Pages": `#/games` as `GamesDashboard` + `GameReview`).

## Problem Statement

`#/games` tells you which openings you play, how deep you stay in book and who leaves it first, and that is all. It cannot say whether leaving the book cost you anything, whether your first moves on your own are good, or where your games are actually lost: the moves after the book, the middlegame or the endgame. You have to open each game on Lichess or Chess.com and read its analysis there, if it has one, at whatever strength that site used, and nothing adds those up across games.

## Solution

Every imported game is analysed move by move against the engine's best move, in your browser, by the same Stockfish the app ships for bot games, at one fixed strength so every game is measured the same way. Each game is split into four **stages** (Book · After book · Middlegame · Endgame), each of your moves gets a **grade** (best, good, inaccuracy, error, blunder) and the stages get an **accuracy** and an **eval change**.

`#/games` becomes a stage-first analytics page (prototype variant B), focused on the openings and showing the other stages too, high-level first and finer as you scroll:

1. **Filters**: time range, side, opening, site, time control.
2. **Headline**: accuracy after book, score (W–D–L), games, one sentence of insight.
3. **The stage strip**: the four stages side by side, each as wide as its average length, each with its eval change a game and its accuracy. Clicking a stage focuses the page on it; Book + After book is selected by default.
4. **Book & after book** (default focus): your openings; the chosen opening's numbers; your costliest habit with the played and best boards, Show game and Practise this line; who leaves the book, when; your first moves on your own as a curve against your other openings; more hotspots; the dumbbell of eval just after the book → eval at the start of the middlegame, per opening.
5. **Middlegame** or **Endgame** (when focused): biggest blunders as board pairs, errors by move number, eval change per stage.
6. **Games**: the list, each with a stage bar.
7. **One game**: winning chances through the game with the stage bands, the book exit marked, clickable error dots that show the position with the move played against the best move.

While analysis runs, the page works over the games analysed so far and says "Analysed N of M". (Since 2026-11-10: a progress bar, "Analysing N of M" with the time left, and placeholders while none is analysed; decisions.md, "Analysis speed and progress".)

## User Stories

**Analysis**
1. As a player with connected sites, I want every imported game analysed without pressing anything, so that the page fills in on its own.
2. As a player, I want my newest games analysed first, so that what I just played shows up soonest.
3. As a player, I want analysis to stop while the tab is hidden and resume when I come back, so that a background tab doesn't drain my laptop.
4. As a player, I want analysis to pick up where it stopped on my next visit, on any device, so that nothing is analysed twice.
5. As a player, I want "Analysed N of M" while games are still waiting, so that I know the numbers will move.
6. As a player, I want every game analysed by the same engine at the same strength, so that a game from my phone and one from my desktop compare.
7. As a player with two tabs open, I want only one of them analysing, so that my machine isn't doing the work twice.
8. As a player in a bot game, I want analysis to wait until the game is over, so that the bot doesn't slow down.
9. As a player whose games were imported before this feature, I want them read again once from the sites, so that they get their moves, time control and ratings and can be analysed.

**Stages and grades**
10. As a player, I want each game split into Book, After book, Middlegame and Endgame, so that I see where I gain and lose.
11. As a player, I want Book to be exactly the moves inside my tree, so that it means the part I studied here.
12. As a player, I want the Middlegame and Endgame to start where Lichess would put them, so that the split matches what I see there.
13. As a player, I want each of my moves graded inaccuracy, error or blunder by Lichess's thresholds, so that the words mean what they mean on Lichess.
14. As a player, I want an accuracy per game and per stage computed Lichess's way, so that a number I know from Lichess means the same here.

**Filters and headline**
15. As a player, I want to narrow the page to a time range (30 days, 3 months, a year), a side, an opening, a site and a time control, so that I can compare like with like.
16. As a player, I want the accuracy of my moves after the book, my score and my game count at the top, so that the one-glance answer comes first.
17. As a player, I want one sentence telling me which stage costs me most, so that I know where to look.

**The stage strip**
18. As a player, I want the four stages drawn as wide as they last on average, with the eval I gain or lose a game in each and my accuracy there, so that the shape of my games is visible at once.
19. As a player, I want clicking a stage to focus the page on it, so that the detail below follows my question.
20. As a player with few endgames, I want a stage with too few games shown as such instead of a noisy number, so that I'm not misled.

**Book & after book**
21. As a player, I want my openings listed with games, score and accuracy after book, so that I can pick one to look into.
22. As a player, I want the chosen opening's score, book depth, eval just after the book and accuracy after book, so that I see how each opening serves me.
23. As a player, I want my costliest habit (the same wrong move in the same position, most often and most costly) with the position, what I played and what was best, so that I fix the thing that costs me most.
24. As a player, I want Show game on the habit to open the game at that move, and Practise this line to take me to the line in the app, so that I can act on it.
25. As a player, I want to see who leaves the book and at which move, so that I know whether my book runs out or I leave it.
26. As a player, I want the accuracy of my 1st to 8th move after the book in this opening against my other openings, so that I see whether I'm lost once the book ends.
27. As a player, I want the next hotspots after the costliest one, so that I have the next things to fix.
28. As a player, I want, for each opening, the eval just after the book next to the eval when the middlegame starts, so that I see which openings I let slip on my own.

**Middlegame and Endgame**
29. As a player, I want my biggest blunders of the stage as positions with the move played and the best move, so that I learn from the worst ones.
30. As a player, I want my errors and blunders by move number, so that I see when in a game I go wrong.
31. As a player, I want the eval change of every stage side by side, so that I see the stage against the others.

**Games and one game**
32. As a player, I want the list of games with date, site and time control, opening, result, accuracy, a bar of its stages and its turning point, so that I find the games worth opening.
33. As a player, I want a game's winning chances through the game with its stages and book exit marked, so that I see where it turned.
34. As a player, I want to click an inaccuracy, error or blunder dot and see the position with my move and the best move side by side, so that I understand it.
35. As a player, I want the game's link on Lichess or Chess.com from the game view, so that I can replay it there.

**Phone and states**
36. As a player on a phone, I want the page in one column with a strip I can read and tap, so that it works at 390px.
37. As a signed-out visitor, I want the same sign-in prompt as today, so that I know why it is empty.
38. As a player with games but none analysed yet, I want "Analysing your games" with the count instead of empty charts, so that I know it is coming.
39. As a player whose browser can't run the engine, I want the page to say so, so that I know why nothing is analysed.

**Maintainer**
40. As the maintainer, I want the stage split, accuracy, grades and every aggregation as pure, tested modules, so that the numbers can be trusted and changed safely.
41. As the maintainer, I want each analysis row to name its engine and its derivation version, so that a new engine re-analyses and a new formula only recomputes.
42. As the maintainer, I want Playwright to run the page with the fake Supabase and a fake engine, never real Stockfish, so that the suite stays fast and deterministic.

## Acceptance Criteria

- `npm test` passes with tests for the Divider port, winning chances, move and game accuracy, grades (cp and mate rules), the stage split, the analysis derivation, every aggregation the page shows, the queue's ordering and the re-import plan.
- `npm run e2e` passes with: the queue analysing seeded games through the fake engine in newest-first order, pausing while hidden, and writing one `game_analysis` row per game to the fake Supabase; "Analysed N of M" moving; the page's headline, strip, focus switch, Book & after-book body, Middlegame/Endgame views, games list and one-game view over seeded analysis rows; the stage-too-few and no-analysis states; the 390px layout.
- After a sync on a project with old games, every game from the last year (up to 500 a site) carries its moves, its time control and both ratings.
- In the running app, signed in with a connected site, games get analysed one after another while the tab is visible, the count rises, and reloading the page continues from where it was.
- The page has no description line under any section or chart title and no explanatory paragraph; the headline sentence is the only prose.

## Implementation Decisions

### Analysis core (pure, `src/analysis/`)

- **Winning chances**: from an eval in centipawns, White's view turned to the mover's: `winningChances = 2/(1+e^(−0.00368208·cp)) − 1` on −1..1, with cp clamped to ±1000 and a mate counted as ±1000 (Lichess `WinPercent`); `Win% = 50 + 50·winningChances`.
- **Move accuracy** (Lichess `AccuracyPercent`): from the mover's Win% before and after the move, `103.1668·e^(−0.04354·(before − after)) − 3.1669`, +1 (the uncertainty bonus), clamped to 0–100; a move that doesn't lower Win% is 100. Use the full-precision constants from https://raw.githubusercontent.com/lichess-org/lila/master/modules/analyse/src/main/AccuracyPercent.scala.
- **Game accuracy** (same source): the Win% series of the whole game; sliding windows of size `(plies)/10` clamped to 2–8 (padded at the start as Lichess does); each move's weight is the standard deviation of its window's Win%, clamped 0.5–12; the side's accuracy is the mean of the weighted mean and the harmonic mean of its move accuracies. **Stage accuracy** for one game is the same formula restricted to that side's moves in the stage, with the weights from the whole-game windows. Over a set of games, a stage's accuracy is the mean of the games' stage accuracies, each weighted by its number of your moves in the stage. Your "accuracy after book" is the same over After book + Middlegame + Endgame together.
- **Grades** (Lichess `Advice`, https://raw.githubusercontent.com/lichess-org/lila/master/modules/tree/src/main/Advice.scala): the drop in the mover's winning chances (−1..1 scale) ≥ 0.3 blunder, ≥ 0.2 error, ≥ 0.1 inaccuracy (Lichess's "mistake" is our **error**). When no cp grade applies, the mate rules: a move that lets the opponent force mate (from a cp score) is a blunder, an error if the mover was already below −700, an inaccuracy below −999; a move that loses the mover's own forced mate is a blunder, an error if still above +700, an inaccuracy above +999. Otherwise **best** when the move played is the engine's best move, else **good**. Grades are kept for both sides (the opponent's feed "who erred" counts later; the page reports yours).
- **Divider** (port of https://raw.githubusercontent.com/lichess-org/scalachess/master/core/src/main/scala/Divider.scala): over the positions of the game, the middlegame starts at the first ply where pieces other than kings and pawns ≤ 10, or either side has fewer than 4 pieces on its back rank, or the mixedness score > 150 (the 2×2-region table, ported verbatim); the endgame, looked for only when a middlegame was found, starts at the first ply with ≤ 6 such pieces; the middlegame is dropped unless it starts before the endgame.
- **Stage split** for a game of `n` plies with `b` book plies (the matcher's `inBookPlies`): Book = plies `[0, b)`; After book = `[b, M)`; Middlegame = `[M, E)`; Endgame = `[E, n)`; where `M = max(b, divider middlegame)` and `E = max(b, divider endgame)`; with no middlegame, `M = E` (or `n`); with no endgame, `E = n`. A stage can be empty; Book and After book always exist as stages, Middlegame and Endgame are "reached" only when non-empty.
- **Eval change** of a stage in one game: your eval at the stage's last position minus at its first (positions `start` and `end` of the half-open ply range), each clamped to ±6 pawns, a mate as ±6. Averaged over the games that reached the stage, it is "+0.3 a game" or "−0.4 a game". **Move cost**: your eval before minus after the move, clamped the same way (used for hotspots and blunder cards, shown "costs −1.5").
- **Turning point**: in a game you didn't win, your error or blunder with the largest winning-chance drop; none if you made none. Its stage is "the stage that decided it".
- **The derivation** (`deriveAnalysis`): from the game's moves, the evals of its `n+1` positions (White's view), the best move at each position and the book plies, it returns the grades per ply, the stage boundaries, your per-stage totals (moves, accuracy, eval change, inaccuracies, errors, blunders), both sides' game accuracy and the turning point. It is what the browser stores and what a formula change re-runs.

### Storage (`supabase/migrations/0004_game_analysis.sql`)

- **`game_analysis`**: `user_id`, `id` (the game's id), primary key `(user_id, id)`, foreign key to `games (user_id, id)` on delete cascade (disconnecting a site drops its analyses); `engine text` (`sf19-lite/n100000`), `version smallint` (the derivation version, starts at 1), `analysed_at timestamptz`; `evals jsonb` (`n+1` evaluations, White's view, the app's `Evaluation` shape: `{cp}`, `{mate}` or `{result}` at a finished position); `best jsonb` (`n+1` best moves, standard UCI, null at a finished position); `grades jsonb` (`n` grades); `stages jsonb` (book plies, middlegame start, endgame start, plies); `summary jsonb` (the per-stage totals, game accuracies, turning point). RLS: the owner reads, inserts, updates and deletes rows whose `user_id` is theirs, and the insert/update check also requires the game row to exist for them.
- **The browser writes the rows** (upsert on `(user_id, id)`), like `progress` and bot games, not through an API function: the rows are the owner's own derived data, RLS already bounds them to the owner's games, and the analysis is computed in the browser anyway; a function would add a hop without adding trust (a client can forge evals either way). Two-way door; ADR 0005.
- **The page reads** every row of the account in pages (`fetchAllPages`, ordered by id), like the games; about 3 KB a game, so 500 games is about 1.5 MB, read once per page visit and kept in memory.
- **Versions**: a row whose `engine` isn't the current one goes back in the queue (after every unanalysed game); a row with the current engine but an older `version` is recomputed in the browser from its stored evals and best moves (no engine) and written back.

### Import: time control, ratings and the one re-import

- `GameSummary` gains optional `speed` (`blitz` | `rapid` | `classical`), `clock` (`"180+2"`, or null), and `ratings` (`{ white, black }`, each number or null). Lichess rows give `speed`, `clock.initial`/`clock.increment` and both players' ratings; Chess.com rows give `time_class`, `time_control` and both ratings. `PlayedGame` carries them through `matchGame`. Bot games set `speed`/`clock` null. Stored in the summary (jsonb), not as columns: the page filters in memory and the summary is where the matcher's other per-game facts are.
- **The re-import**: a connection's cursor gains `summaryVersion`. A sync of a connection whose cursor has none (every existing connection) reads that site's first-sync window again (a year or 500 games), matches it, and **upserts with overwrite** every game it finds, so stored games get their moves, time control and ratings (and a fresh book verdict from today's tree); then it sets `summaryVersion: 2` and continues as before. New connections start at 2. Games older than that window keep no moves and are never analysed; they don't count in M.
- The derived `inBookPlies` can change on a re-import (the tree may have changed since); a stored analysis whose `stages.book` differs from the game's current `inBookPlies` is recomputed (no engine), like an older `version`.

### The engine and the queue (`src/analysis/queue`, `src/game/engine`)

- `BotEngine` gains `analyseNodes(fen, nodes)`: `ucinewgame`, `position fen`, `go nodes N`, returning the eval (White's view) and best move; one `ucinewgame` per position so each eval depends only on its position and the node limit. A finished position (mate, stalemate) is scored with chess.js (as `build-evals` does) and never sent.
- **The node limit**: `ANALYSIS_NODES = 100_000` per position, to start. At 100k nodes Stockfish 19 lite plays far above the players' levels (all under 2000 in the trees' levels), so its grades of 5/10/15-point winning-chance drops are stable, and the research estimate is about 10–30 s for an 80-position game on a laptop. Ticket 03 benchmarks it (desktop and a mid-range phone, 50k/100k/200k) and may change the number before any row is written; after that, changing it is a new `engine` id and a full re-analysis.
- **The queue** is held by `Root` beside the visit sync (`useAnalysisQueue(session)`), so it runs on any page while signed in. The work list: the account's games with moves and no current analysis, newest first (by `playedAt`); bot games are not analysed. It starts after the visit sync settles, analyses one game at a time (each position in turn in one worker), writes the row when the game is done, then the next. It pauses when the tab is hidden (`visibilitychange`; the current position finishes, the game resumes from its first position on return), while a bot game is in progress, and when signed out. Only one tab analyses: the queue holds a Web Lock (`navigator.locks`, name `e4pawn-analysis`); another tab waits for it. Nothing about progress is stored locally: the work list is recomputed from the games and the rows on each start, so a reload or another device resumes where the rows end.
- **"A few games at a time" for the page**: the queue publishes each finished row; the page folds them in and re-aggregates at most once every 3 games or 10 s, so charts don't jitter.
- A game the engine fails on (worker error, timeout of 60 s per position) is skipped for this visit and retried next visit; the engine failing to load stops the queue and the page says "Analysis isn't available in this browser".
- The engine loads lazily (only when there is work), never bundled; the existing gotchas stand (never import `scripts/stockfish.ts` or `stockfish` from `src/`).

### Aggregations (pure, `src/analysis/aggregate`)

- Inputs: the games (summaries) joined with their analysis rows, after the filters. Every number the page shows comes from one pure function: `headline`, `stageRows` (per stage: games reached, accuracy, eval change a game, average length in plies, inaccuracies/errors/blunders per 100 of your moves), `openingRows` (per opening and side: games, score, average book depth in moves, share where you left first, eval just after the book, eval at the middlegame start, accuracy after book), `hotspots`, `bookExits`, `afterBookCurve`, `dumbbell`, `blunders`, `errorsByMove`, `gameRow`, `gameDrill`.
- **Filters**: time range 30 days / 3 months / 1 year (default 3 months), side (Both / White / Black), opening (All or one, as {Opening} as {Side}), site (Both / Lichess / Chess.com), time control (All / Blitz / Rapid / Classical). Kept in the URL query (`#/games?range=…`), so a filtered view can be linked.
- **Headline insight**, one sentence, by template: "You lose most in the {stage} ({eval change} a game)" from the reached stage (≥ 5 games, After book onwards) with the lowest eval change, plus ", and {k} of your {m} games you didn't win turned in the {stage}" from turning points when `m ≥ 3`; when every stage gains: "You gain in every stage after the book"; under 5 analysed games: "Not enough analysed games yet".
- **Hotspots**: your moves in the After book stage graded inaccuracy or worse, grouped by position key + move played; per group: count, mean cost, the games (newest first), and the book exit node of those games (for Practise). Ranked by **count × mean cost**. The costliest habit is the top group with count ≥ 2 (none: the card is hidden); "More hotspots" shows the next three.
- **The after-book curve**: for k = 1..8, the mean accuracy of your k-th move after the book, over the chosen opening's games that have one, against the same for each of your other openings (gray); a point with fewer than 3 games is left out.
- **The dumbbell**: per opening and side (≥ 3 games), the mean eval just after the book (the position after the move that left it; the book's last position when nobody left) and the mean eval at the start of the Middlegame (the Endgame's start when the game skipped it, the last position when it reached neither), both clamped ±6; the bar is red when the second is lower, blue when higher.
- **Who leaves the book, when**: per move number 1..12+ (the book's end), the games where you left, the opponent left, or the line ended.
- **Errors by move number**: your errors and blunders per 100 of your moves in bins of 5 moves (1–5, 6–10, … 56–60+), with each bin's stage mix as a thin strip.
- **Biggest blunders**: your blunders in the focused stage, by winning-chance drop, top 4.
- **Too few games**: a stage reached by fewer than 5 games of the selection shows "–" for its numbers and "{n} games" in the strip, and its focused view shows only its title and "Not enough games yet". An opening with fewer than 3 games is listed but has no curve or dumbbell row. No trend over time is drawn in this spec (see Out of Scope).

### The page (`#/games`, `GamesPage` + new components; `GamesDashboard`, `GameReview` and `src/games/dashboard.ts` retire)

- Order and content as in the Solution, following the prototype's variant B layout (`src/proto/analytics/VariantB.tsx`, `parts.tsx`, `charts.tsx` on `prototype/analytics`) plus variant A's dumbbell (`charts.tsx`), with these changes from the prototype: stage names Book · After book · Middlegame · Endgame; grades inaccuracy · error · blunder; no average-eval-through-the-game line; no weekly trend; no "blitz against rapid" chart.
- **Minimal text** (David's firm preference): short, plain titles ("Book & after book", "Your costliest habit", "Who leaves the book", "Your first moves on your own", "More hotspots", "After the book → middlegame", "Biggest blunders", "Errors by move", "Eval by stage", "Games"); no description line under any section or chart; no explanatory paragraphs; the headline sentence is the only prose. Legends, axis labels and tooltips stay terse.
- **The strip**: a tablist of four tabs; Book and After book form one selection (clicking either selects both); Middlegame and Endgame each select themselves. Each segment's `flex-grow` is the stage's average length in plies (minimum 6). Segment text: name, eval change a game ("+0.3 a game"; Book shows "to move {n}"), accuracy.
- **One game** is a dialog (the existing `review-dialog` pattern): header (date, site, speed, your rating v theirs, opening as side, result), stage accuracies, the winning-chances line (your view) with stage bands, the book exit as a marked vertical, dots on your inaccuracies (yellow), errors (orange) and blunders (red); clicking a dot (or Show game's target ply) shows the grade, "{stage}, move {n}. You played {SAN} · best was {SAN} · winning chances {a}% → {b}%", and the played/best board pair; ←/→ step between your graded moves; a link to the game on its site.
- **States**: signed out, off, no site, loading and error keep today's `gamesView` states. Populated but nothing analysed: the filters, "Analysing your games · {N} of {M}" and no charts. Partly analysed: everything over the analysed games, "Analysed {N} of {M}" beside the filters. All analysed: the count is hidden. Engine unavailable: "Analysis isn't available in this browser". The visit sync's "Syncing…" stays.
- **Phone (≤ 760px)**: one column; filters wrap as segmented rows (the opening select full width); the headline numbers in one row with the sentence below; the strip becomes a 2×2 grid of equal tiles (widths by length only on wider screens), keeping its tab roles; the openings list becomes a horizontal row of chips; board pairs stack (played above best); charts take the full width with fewer axis labels; the games list becomes one card per game (date · site, opening, result, accuracy, stage bar, turning point); the game dialog is full screen.
- Colours: the stage colours, grade colours and chart greys are new tokens on `:root` in `App.css` (dark-mode guard as the rest), no literals. Charts are hand-written SVG as in the prototype (no chart library). Motion respects `prefers-reduced-motion`.

## Testing Decisions

- Test external behaviour: given moves, evals and book plies, what grades, stages and numbers come out; given seeded games and rows, what the page shows. Never the queue's internals or component structure.
- **Seam 1: the pure modules (Vitest, `node` env, colocated).** Divider (hand-built positions for each trigger, the dropped middlegame, the endgame-only-after-a-middlegame rule, a full game checked against Lichess's division), winning chances and accuracy (values against Lichess's published examples and hand calculations), game accuracy (windows, weights, harmonic mean), grades (each threshold and each mate rule), the stage split (book longer than the Divider's middlegame; no middlegame; no endgame; empty After book), `deriveAnalysis`, every aggregation, the queue's work list (newest first, engine/version re-queue, recompute-only cases), the cursor's re-import plan and the parsers' new fields. Catches every number; misses the worker, the DOM and RLS.
- **Seam 2: Playwright with the fake Supabase (`e2e/fakes/account.ts`) and a fake engine.** The fake Supabase gains a `game_analysis` table (GET with paging, upsert, delete-cascade with games). Page tests seed games and analysis rows built in Node by `e2e/fakes/analysis.ts`, which runs the real `deriveAnalysis` on scripted evals (no engine). Queue tests use a **fake engine worker**: the analysis queue takes its worker URL from the same `?engine=<url>` parameter that bot games already read (`engineUrlParam` in `App.tsx`, moved to `src/game/engine.ts` and shared); the test points it at a URL fulfilled by `page.route` with a script generated by `e2e/fakes/engine.ts` (a UCI responder: `uciok`, `readyok`, and for `go nodes N` an `info … score cp X` + `bestmove` from a table the generator builds with chess.js for the fixture positions). Real Stockfish never loads in e2e. Cost: the seam exists (`createEngine(url)`, `?engine=`) but no test uses it yet; ticket 03 proves a route-fulfilled script loads as a Web Worker in Chromium, and if it doesn't, writes the generated script to a git-ignored `e2e/.generated/` file that Vite serves. Catches the queue's order, pausing, the writes, the page's rendering and states; misses the real engine's speed and numbers (ticket 03's benchmark covers that by hand).
- **Fixtures**: a dozen real games (UCI moves from the trees' lines plus a continuation into a middlegame and an endgame), across two sites, both sides, three openings, two speeds, wins/draws/losses, with scripted evals making a known costliest habit, a known blunder in each later stage and one game without an endgame; the expected numbers are asserted from the pure modules, not hard-coded twice.
- Prior art: `src/games/dashboard.test.ts` (aggregations), `src/game/score.test.ts` (engine-derived scoring), `e2e/games.spec.ts` (the Games page through the fake; its report tests are rewritten), `api/sync.test.ts` with `api/_lib/fake.ts` (the sync and its cursor).

## Dependencies

- The profiles stack (Supabase, `games`, the server sync, `#/games`) and ADR 0004's sync on visit, all on master.
- The engine files from `scripts/prepare-engine.ts` (`public/engine/`), already served for bot games.
- A real project needs the new migration applied (`supabase db push`, as `scripts/setup-account.sh` does).

## Risks

- **Engine time on big histories**: 500 games × ~20 s is close to 3 hours of visible-tab time. Contained by newest first, the page working over what is analysed, the count, and resumption across visits and devices. The benchmark may lower the node limit.
- **Phones**: a mid-range phone may be 3–4× slower and warm up; the queue only runs while the tab is visible and pauses for bot games. If the benchmark shows phones far too slow, the decision of whether phones analyse at all goes to David.
- **Authorization**: the browser writes `game_analysis` under RLS; the policy pins `user_id = auth.uid()` and requires the game to be the owner's, so no row can touch another account. A forged row only misleads its own author.
- **Migration / re-import**: the re-import overwrites summaries, so a game's book verdict can change to today's tree; analyses whose book plies changed are recomputed. A site that fails mid-re-import keeps `summaryVersion` unset and retries next sync; the overwrite is idempotent.
- **Concurrency**: two tabs could both analyse; the Web Lock prevents it (browsers without `navigator.locks` fall back to analysing anyway: an upsert of the same row twice is harmless).
- **Payload**: reading all rows each visit is ~1.5 MB at 500 games; acceptable now, and the rows can be trimmed (drop `best` for good/best moves) later.
- **GPL**: unchanged; the engine stays a separate program loaded as a worker.

## Verification

- `npm run lint && npm run build && npm test && npm run e2e` (the repo's full check).
- `npm run dev`, sign in to a real or local Supabase with a connected site, open `#/games`: "Analysed N of M" rises while the tab is visible and stops while hidden; switch stages; open a game and click its dots; check 390px in the browser's device mode.
- Ticket 03's benchmark numbers recorded in its ticket file.

## Out of Scope

- A server engine (a possible future paid tier) and Lichess/Chess.com evals of any kind.
- Analysing bot games; analysing positions the page doesn't show (no variations, no multi-PV).
- Trends over time (the average-eval-through-the-game line and the weekly endgame trend both failed in the prototype; a monthly trend with a minimum count can come later).
- Blitz-against-rapid comparison charts (the time-control filter covers it).
- Coaching text about a move (the harness spec's game debrief).
- Re-importing games older than a year or past 500 a site.
- Changing Practice, readiness or bot-game scoring; the per-ply analysis doesn't feed them yet.

## Further Notes

- The prototype's mock data (`src/proto/analytics/mock.ts`) is a useful shape reference for the fixtures but is not ported: its moves after the book are random.
- The prototype's charts module is the starting point for the SVG charts (book exits, after-book curve, errors by move, dumbbell, stage bars, win% graph).
- `GameSummary` stays inside the version-1 record rules: the new fields are optional, so bot games in the browser record keep loading.

## Tickets

- `issues/01-analysis-core.md` The analysis core: Divider, winning chances, accuracy, grades, stages (blocked by: none)
- `issues/02-schema-and-reimport.md` The `game_analysis` table, time control and ratings on games, and the one re-import (blocked by: none)
- `issues/03-analysis-queue.md` The analysis queue: games analysed in the background, written to the account; the node-limit benchmark (blocked by: 01, 02)
- `issues/04-stage-first-page.md` The stage-first Games page: filters, headline and the stage strip (blocked by: 03)
- `issues/05-games-list-and-one-game.md` The games list and one game (blocked by: 04)
- `issues/06-book-and-after-book.md` Book & after book (blocked by: 05)
- `issues/07-middlegame-and-endgame.md` The Middlegame and Endgame views (blocked by: 05)
