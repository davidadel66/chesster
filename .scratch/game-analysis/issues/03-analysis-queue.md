# 03: The analysis queue: games analysed in the background, written to the account

Status: ready-for-agent

Blocked by: 01, 02

## Spec

`.scratch/game-analysis/spec.md` ("The engine and the queue", "Versions", "Testing Decisions"); ADR 0005.

## What to build

Signed in with games, your games get analysed while any tab of the app is visible: newest first, one game at a time in the Stockfish 19 lite worker at a fixed node limit per position, each finished game's analysis (from ticket 01's `deriveAnalysis`) written to its `game_analysis` row by the browser under RLS. It pauses when the tab is hidden, during a bot game and when signed out; only one tab analyses (a Web Lock); a reload or another device resumes from the stored rows. Rows with another engine id are re-queued after the unanalysed games; rows with an older derivation version or a changed book plies are recomputed without the engine. `#/games` shows "Analysed N of M" (beside today's report, which ticket 04 replaces). Demoable: open the app with a connected site and watch the count rise.

First, the **benchmark**: time 50k, 100k and 200k nodes per position over three real games on a laptop and a mid-range phone; record the numbers in this ticket's Comments and settle `ANALYSIS_NODES` (100k unless the numbers say otherwise; if phones are far too slow, ask David whether phones analyse). The engine id encodes the node limit.

## Acceptance criteria

- [ ] `BotEngine` gains a node-limited analysis (`go nodes N`, one `ucinewgame` per position); finished positions are scored with chess.js and never sent; a 60 s per-position timeout skips the game for this visit.
- [ ] The work list (pure, tested): games with moves and no current row, newest first, then other-engine rows; bot games excluded; recompute-only cases split out.
- [ ] Held by `Root` beside the visit sync, starting after it settles; pause/resume on `visibilitychange`, bot games, sign-out; the Web Lock; the engine loaded only when there is work.
- [ ] Rows upserted with engine id and version; the page receives each finished row.
- [ ] `#/games` shows "Analysed N of M" while games wait and hides it when all are done; "Analysis isn't available in this browser" when the engine can't load.
- [ ] E2E: the fake engine worker (`e2e/fakes/engine.ts`, a generated UCI responder over a chess.js-built table for the fixture positions) served through the shared `?engine=` parameter (moved from `App.tsx` into `src/game/engine.ts`) and `page.route`; prove a route-fulfilled script runs as a Web Worker in Chromium, else serve it from a git-ignored `e2e/.generated/` file. Tests: newest-first order of the writes, pausing while hidden, one row per game in the fake Supabase with the asserted node limit, the count moving, a reload not re-analysing. Real Stockfish never loads in e2e.
- [ ] Benchmark numbers recorded; full check green.

## Files likely touched

`src/game/engine.ts`, `src/App.tsx` (the `?engine=` helper moves), new `src/analysis/queue.ts` (pure work list) and a hook beside `src/account/visitSync.ts`, new `src/account/analysis.ts` (read/write rows, paged), `src/Root.tsx`, `src/components/GamesPage.tsx`, `src/components/GamePanel.tsx` (bot game in progress signal), `e2e/fakes/engine.ts`, `e2e/games.spec.ts`.

## Tests

Vitest for the work list and versioning; Playwright for the queue through the fake engine and fake Supabase.
