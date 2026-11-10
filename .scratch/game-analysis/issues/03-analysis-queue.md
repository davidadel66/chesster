# 03: The analysis queue: games analysed in the background, written to the account

Status: ready-for-human (built on `ga/03-analysis-queue`; left for a human: merge, the phone benchmark on a real mid-range phone, and the running-app check with a connected site once 0004 is applied)

Blocked by: 01, 02

## Spec

`.scratch/game-analysis/spec.md` ("The engine and the queue", "Versions", "Testing Decisions"); ADR 0005.

## What to build

Signed in with games, your games get analysed while any tab of the app is visible: newest first, one game at a time in the Stockfish 19 lite worker at a fixed node limit per position, each finished game's analysis (from ticket 01's `deriveAnalysis`) written to its `game_analysis` row by the browser under RLS. It pauses when the tab is hidden, during a bot game and when signed out; only one tab analyses (a Web Lock); a reload or another device resumes from the stored rows. Rows with another engine id are re-queued after the unanalysed games; rows with an older derivation version or a changed book plies are recomputed without the engine. `#/games` shows "Analysed N of M" (beside today's report, which ticket 04 replaces). Demoable: open the app with a connected site and watch the count rise.

First, the **benchmark**: time 50k, 100k and 200k nodes per position over three real games on a laptop and a mid-range phone; record the numbers in this ticket's Comments and settle `ANALYSIS_NODES` (100k unless the numbers say otherwise; if phones are far too slow, ask David whether phones analyse). The engine id encodes the node limit.

## Acceptance criteria

- [x] `BotEngine` gains a node-limited analysis (`go nodes N`, one `ucinewgame` per position); finished positions are scored with chess.js and never sent; a 60 s per-position timeout skips the game for this visit.
- [x] The work list (pure, tested): games with moves and no current row, newest first, then other-engine rows; bot games excluded; recompute-only cases split out.
- [x] Held by `Root` beside the visit sync, starting after it settles; pause/resume on `visibilitychange`, bot games, sign-out; the Web Lock; the engine loaded only when there is work.
- [x] Rows upserted with engine id and version; the page receives each finished row.
- [x] `#/games` shows "Analysed N of M" while games wait and hides it when all are done; "Analysis isn't available in this browser" when the engine can't load.
- [x] E2E: the fake engine worker (`e2e/fakes/engine.ts`, a generated UCI responder over a chess.js-built table for the fixture positions) served through the shared `?engine=` parameter (moved from `App.tsx` into `src/game/engine.ts`) and `page.route`; prove a route-fulfilled script runs as a Web Worker in Chromium, else serve it from a git-ignored `e2e/.generated/` file. Tests: newest-first order of the writes, pausing while hidden, one row per game in the fake Supabase with the asserted node limit, the count moving, a reload not re-analysing. Real Stockfish never loads in e2e.
- [x] Benchmark numbers recorded; full check green.

## Files likely touched

`src/game/engine.ts`, `src/App.tsx` (the `?engine=` helper moves), new `src/analysis/queue.ts` (pure work list) and a hook beside `src/account/visitSync.ts`, new `src/account/analysis.ts` (read/write rows, paged), `src/Root.tsx`, `src/components/GamesPage.tsx`, `src/components/GamePanel.tsx` (bot game in progress signal), `e2e/fakes/engine.ts`, `e2e/games.spec.ts`.

## Tests

Vitest for the work list and versioning; Playwright for the queue through the fake engine and fake Supabase.

## Comments

### Benchmark (2026-11-10, agent)

Stockfish 19 lite single (`public/engine/stockfish-19-lite-single.js`, the app's worker) in Playwright Chromium against the dev server, one `ucinewgame` + `position fen` + `go nodes N` per position, finished positions skipped, timed in the page. Three real games: Lichess HqjDTU4A (91 plies) and kAdOQKeh (136 plies) from `src/analysis/__fixtures__/lichessGames.ts`, and Fischer–Spassky 1972 game 6 (81 plies). Laptop: Apple M3 Pro (11 cores; the worker uses one), load average 3.6–4.8 during the runs (an unrelated process was busy).

| nodes | s / position (mean, 3 games) | slowest position | s / game (81 · 91 · 136 plies) |
| --- | --- | --- | --- |
| 50,000 | 0.050 | 0.06 | 4.3 · 4.7 · 6.3 |
| 100,000 | 0.099 | 0.12 | 8.6 · 9.3 · 12.4 |
| 200,000 | 0.198 | 0.24 | 17.3 · 18.7 · 24.7 |

About 1 M nodes/s, linear in N; a second 50k pass matched the first within 0.1 s a game. **`ANALYSIS_NODES` stays 100,000** (engine id `sf19-lite/n100000`): about 10 s for a typical game on this laptop, inside the spec's 10–30 s estimate, so 500 games are about 1.5 hours of visible-tab time; a phone 3–4× slower is about 30–45 s a game, not "far too slow", so phones analyse too (the owner may still say otherwise).

The phone was not measured: no phone was at hand, and Chromium's CPU throttling (`Emulation.setCPUThrottlingRate` 4×) does not reach dedicated workers (the 4× run gave the same 0.1 s a position). Measuring a real mid-range phone (open the app with a connected site, watch the count) is left for a human.
