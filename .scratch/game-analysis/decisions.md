# Game analysis decisions

Spec: [spec.md](spec.md). ADR: `docs/adr/0005-game-analysis-in-the-browser.md`.

## Approved by David (2026-11-10, after the analytics prototype, branch `prototype/analytics` at 2b0747e)

- **2026-11-10 — The Games page is stage-first (prototype variant B), plus variant A's dumbbell.** David chose variant B over A (opening-first) and kept A's "eval just after the book → eval at the middlegame" dumbbell per opening. The average-eval-through-the-game line and the weekly endgame trend failed in the prototype and are not built. Replaces the profiles spec's report (`GamesDashboard`, `GameReview`).
- **2026-11-10 — The headline metric is eval lost per stage, with accuracy beside it.** David.
- **2026-11-10 — Minimal text.** David, a firm preference: short plain titles, no description line under sections or charts, no explanatory paragraphs; the one-sentence headline insight stays.
- **2026-11-10 — Stage names Book · After book · Middlegame · Endgame; grades inaccuracy / error / blunder (+ best / good).** David. "Opening" stays the course and "mistake" stays the opponent's punishable move, so Lichess's "mistake" grade is our "error"; added to CONTEXT.md.
- **2026-11-10 — Analysis runs in the browser on the shipped Stockfish 19 lite worker, at one fixed strength, in the background, one engine for every game; no site evals.** David. A server engine is a possible future paid tier. ADR 0005.
- **2026-11-10 — Stages: Book from the tree; After book / Middlegame / Endgame by Lichess's Divider, ported. Accuracy, winning chances and grades by Lichess's formulas.** David, with the sources linked in the spec.
- **2026-11-10 — A `game_analysis` table, one row per game keyed `(user_id, id)`, with an analysis version; time control and both ratings on each game; old games without moves re-imported once.** David.

## Decided while writing the spec (two-way doors; agent, 2026-11-10)

- **The browser writes `game_analysis` rows under RLS**, not through an API function. Rejected: a `POST /api/analysis` function. The rows are the owner's own derived data; RLS pins them to the owner's games; a function would add a hop without adding trust, since the evals come from the browser either way. Same pattern as `progress` and bot games.
- **Node limit 100,000 per position to start**, benchmarked in ticket 03 (50k/100k/200k, desktop and phone) before any row is written. Rejected: a time limit (results would differ by device) and a depth limit (time per position varies wildly).
- **Row layout: jsonb arrays per game (evals, best, grades, stages, summary), `engine` text + `version` smallint.** Rejected: one row per move (tens of thousands of rows, always read whole). A new engine re-analyses; a new `version` only recomputes from stored evals.
- **Time control and ratings live in `GameSummary` (optional fields), not new columns.** Rejected: columns on `games`. The page filters in memory; the summary already holds the matcher's per-game facts.
- **The re-import is driven by `summaryVersion` on the connection's cursor**: the next sync re-reads the first-sync window (a year or 500 games) and overwrites the summaries. Rejected: a one-off script (needs the service key on a laptop and misses accounts created later) and a per-game flag (no way to fetch single games cheaply from Chess.com).
- **The queue runs app-wide in `Root` while signed in and the tab is visible**, not only on `#/games`. Rejected: Games-page only (a history would take hours of staring at one page).
- **Newest first; pause when hidden, during a bot game and signed out; resume from the stored rows** (no local queue state). Rejected: oldest first; a persisted queue (the rows already say what is done).
- **One tab analyses, by a Web Lock.** Rejected: a BroadcastChannel leader election (more code for the same result).
- **The page re-aggregates at most every 3 games or 10 s while analysis runs.** Rejected: on every row (charts jitter).
- **Incomplete analysis: the page shows everything over the analysed games, with "Analysed N of M"; none analysed: the filters and "Analysing your games · N of M", no charts.** Rejected: hiding the page until done.
- **Too few: a stage reached by fewer than 5 games shows "–" and its count; its view says "Not enough games yet". An opening under 3 games has no curve or dumbbell row.** Rejected: showing noisy numbers with a warning line (against minimal text).
- **Phone (≤ 760px): one column; the strip as a 2×2 grid of equal tiles; opening chips in a row; board pairs stacked; games as cards; the game view full screen.** Rejected: a horizontally scrolling strip (the prototype's 390px shot clips the Endgame).
- **The after-book curve: your 1st–8th move after the book, mean move accuracy, the chosen opening against each of your other openings, points under 3 games left out.**
- **Hotspots: your After-book moves graded inaccuracy or worse, grouped by position + move, ranked by count × mean cost; the costliest habit needs count ≥ 2.** Rejected: book exits only (misses the habits one move later) and count alone (frequent but cheap habits on top).
- **Filters: 30 days / 3 months / 1 year (default 3 months), side, opening, site, time control (All / Blitz / Rapid / Classical), kept in the URL.**
- **Bot games are not analysed and not on the page.** Rejected: analysing them (games against a weakened bot skew the stats). They still count for readiness and full days.
- **The test seams: Vitest for the pure modules; Playwright with the fake Supabase and a fake engine worker served through the existing `?engine=` seam and `page.route`; page fixtures built in Node by the real `deriveAnalysis`.** Rejected: loading real Stockfish in e2e (slow, nondeterministic across machines).
- **Ticket order: the games list and one-game view come before the stage bodies** (both stage bodies open games from it), so the split is seven tickets, not six.

## Decided while building (two-way doors; agent)

- **2026-11-10 — `ANALYSIS_NODES` stays 100,000 (ticket 03's benchmark).** Chromium on an M3 Pro: 0.05 / 0.10 / 0.20 s a position at 50k / 100k / 200k, so about 10 s a game at 100k (table in `issues/03-analysis-queue.md`). Rejected: 50k (half the time, a weaker yardstick for no need) and 200k (twice the time for grades of players under 2000). Phones not measured (CPU throttling doesn't reach workers); estimated 30–45 s a game, so they analyse too unless David says otherwise.
- **2026-11-10 — The queue lets go of the Web Lock while paused**, and reads the rows again whenever it takes the lock after waiting or after a pause. Rejected: holding the lock while hidden (a hidden tab would block a visible one). Waiting tabs show the count from their own first read.
- **2026-11-10 — The queue starts on the visit sync's `settled` (its first check, and the sync if one was due, finished) and starts over, from the rows, after any sync of this tab that added games** (`onGamesAdded` in `src/account/connections.ts`: the visit sync's, Refresh's, a connect's). A game started over loses at most its own few seconds.
- **2026-11-10 — A finished position is a checkmate, a stalemate or insufficient material** (`finishedEval`, shared with the scripts' `gameOverResult`); the fifty-move clock and repetition are claims, so the engine scores those positions. Found in review.
- **2026-11-10 — A row a newer app wrote (`version` above this app's) is never recomputed**, even with other book plies, so it is never written back older. Found in review.
- **2026-11-10 — Recomputes run before analyses, and need no engine.** A row whose evals don't fit the game's moves (the moves changed) is re-analysed with the other-engine rows. A row with a newer `version` than this app's is left as current.
- **2026-11-10 — A bot game holds the queue while its engine is busy (playing or scoring)**: `GamePanel` reports it up through `App` to `Root` (`onBotGameBusy`), not through a module-level store.
- **2026-11-10 — The count sits in the connection status card**: "Analysed N of M" while games wait, nothing when all are done, "Analysis isn’t available in this browser" when the worker can't load (or answer `uciok` within 60 s). Ticket 04 moves it beside the filters.
- **2026-11-10 — The strip leads with each stage's eval change a game, its accuracy beside it** (David's "headline metric is eval lost per stage, with accuracy beside it"); the prototype led with accuracy. Book leads with "to move {n}". Ticket 04, found in review.
- **2026-11-10 — The page reads the analysis rows itself with the games** (paged, as the spec's "Storage" says), and folds the queue's rows on top, the later `analysed_at` winning; a failed read of the rows keeps the games. "Analysed N of M" is the live `workList` count. Rejected: the page waiting for the queue's first read (the queue starts only after the visit sync settles).
- **2026-11-10 — A row that fits its game is shown even while it waits for a recompute or a new engine**: its numbers are the best there are until the queue replaces it. Rejected: hiding those games (the page would empty out on every engine change).
- **2026-11-10 — Bot games are off the Games page entirely, signed in or out** (this decision record: "not on the page"); signed out, the page is the prompt alone. The `#/games` filters are the hash's query; a filter change is `location.replace` and re-renders without a view transition or a scroll to the top.
- **2026-11-10 — The insight says "You gain in every stage after the book." when no reached stage shows a loss at one decimal** (0.0 counts as no loss); its turning-point clause is left out when no game turned in that stage. The time range runs back from when the page opened.
