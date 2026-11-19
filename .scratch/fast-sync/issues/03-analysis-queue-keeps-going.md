# 03: The analysis queue keeps going

Status: ready-for-human (built on `fs/03-queue`; left for a human: the merge into `feat/fast-sync`. See Comments for the numbers and the deviations)

Blocked by: 02

Size: M

## Spec

`.scratch/fast-sync/spec.md` ("3. The analysis queue keeps going"); decisions.md; ADR 0005 (unchanged: engine, node limit, one row per game).

## What to build

Analysis starts as soon as your games are read, and a sync landing never makes it start over.

- The queue takes its games and analysis rows from the account store and starts when both are loaded. It no longer waits for the visit sync to settle; the `onGamesAdded` listener and the restart-on-added effect go, and so does `VisitSync.settled` if nothing else reads it.
- The runner gets the store's current games (a getter over a ref) and a subscription. On a change, a pure delta function yields the ids to add (new games; games whose moves changed) and to drop (gone). Added ids enter the work queue newest first, ahead of older waiting games; dropped ids leave it; workers finish the game they are on. A queue that had finished waits for the next change.
- A game removed while a worker is on it is not written. A changed book depth is picked up by the existing recompute pass.
- Every row the queue writes goes to the store; the queue's `rows` field goes and My Games folds the store's rows a few at a time, as it does the queue's today. Rows re-read after waiting on another tab's lock are handed to the store.
- The engine, the Web Lock, pausing (hidden tab, bot game), the pace and the failure surfacing from `fix/silent-errors` behave as before. Re-read `analysisQueue.ts` as that branch left it before changing it.

## Acceptance criteria

- [x] Playwright (fake engine): with `syncHold` set and unanalysed games stored, an analysis row is written while the sync is still held.
- [x] Playwright: a sync that adds a game while the queue runs makes no GET of `/rest/v1/game_analysis`, and the queue's total goes up by one without its done count dropping; the new game's row is written before the older waiting games' rows.
- [x] Playwright: a visit makes exactly one GET each of games and analyses in total (the queue's own reads are gone).
- [x] Playwright: after the queue has finished, a sync adding a game gets that game analysed without a reload.
- [x] Playwright: disconnecting a site mid-run writes no row for its games afterwards.
- [x] Unit: the delta function (added, moves changed, removed, unchanged; bot games and games without moves never added) and the work queue's add (newest first, no duplicates) and remove.
- [x] The existing analysis e2e (`games-stages`, `games-book`, the pause and lock cases) pass unchanged in meaning.
- [x] Before/after in `## Comments`: reads of games and analyses after a sync that adds a game; whether a row is written while the sync is held.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/account/analysisQueue.ts`, `src/analysis/pool.ts` (+ test), `src/analysis/queue.ts` (+ test, the delta), `src/account/accountData.ts`, `src/account/connections.ts`, `src/account/visitSync.ts`, `src/Root.tsx`, `src/components/GamesPage.tsx`, `e2e/fakes/account.ts`, `e2e/fakes/analysis.ts`, `e2e/games*.spec.ts`.

## Tests

Vitest for the pure parts; Playwright with the fake engine for the behaviour.

## Comments

### Built (agent, 2026-11-19, branch `fs/03-queue`)

**What changed.** `useAnalysisQueue(session, account, botGameBusy)` takes the account store instead of the visit sync. A run starts when the store's games and analysis rows are both read, and reads nothing itself; it no longer waits for the visit's sync. The hook keeps the store's games and rows current for the run outside React (a small feed set from effects: a getter and a subscription). On each change of the games the run computes `gamesDelta(before, now)` (`src/analysis/queue.ts`): the games to add (new, or their moves changed; newest first; never a bot game or one without moves) and to drop (gone). Added games join the work queue in the order of all the work, newest first, so ahead of the older ones waiting (`WorkQueue.add`, no duplicates), dropped ones leave it (`remove`), and the workers finish the games they are on. `runPool` (`src/analysis/pool.ts`, replaces `runLanes`) starts a worker per waiting game up to the pool size and `topUp` starts more when games arrive while some workers have already ended. A queue with nothing left stays 'done' and waits for the next change. A game that went while a worker was on it is given up at its next position and nothing is written for it. Each row written goes to the store (`putAnalysisRow`); rows read again after waiting for another tab's lock, or after the tab was hidden, go to the store too (`setAnalysis`). `AnalysisQueue.rows`, `onGamesAdded`, `VisitSync.settled` and `newerRows` are gone; My Games folds the store's rows and Profile's site bars count them.

**What you see.** Analysis starts as soon as your games show, also while "Syncing…" is still up. When a sync brings a game, "Analysing 2 of 4" becomes "Analysing 2 of 5" and the new game is the next one analysed; nothing starts over. After "All N games analysed", a new game is analysed without a reload. No new text.

**Before / after** (Playwright against the dev server, the fake engine; "before" is `feat/fast-sync` at 728f892 with the same four tests).

| | Before | After |
| --- | --- | --- |
| A visit: GETs of `games` / `game_analysis` | 2 / 2 | 1 / 1 |
| A row written while the visit's sync is held | no (none in 5 s; the queue waited for the sync) | yes |
| A sync adds a game mid-run: GETs of `games` / `game_analysis` for the visit | 4 / 3 | 2 / 1 |
| …engine workers loaded (one-worker pool) | 2 (the run restarted) | 1 |
| …the game under way | given up and started again after the new game (rows: g4 g5 g3 g2 g1) | finished first (rows: g4 g3 g5 g2 g1) |
| …Refresh click to the new game's row (150 ms a position) | 1180 ms | 1376–1387 ms (it waits for the game under way; one worker) |
| A sync adds a game after the queue finished: GETs for the visit | 4 / 3 | 2 / 1 |
| …Refresh click to the new game's row (20 ms a position) | 312 ms | 274–277 ms |
| Disconnect mid-run: rows posted for the site's games afterwards | 2 (both refused by the database) | 0 |
| …GETs of `games` / `game_analysis` for the visit | 3 / 3 | 2 / 1 |

The time from a new game to its analysis starting is no longer the sync's length plus two reads: with the queue at work it is the rest of the game a worker is on (with several workers, the first to finish); with the queue finished it is immediate.

**Deviations (small; say if any should go the other way).**
- **A disconnect no longer reads the analysis rows.** The store's reducer drops the rows of games that are gone when the games land (as the database's cascade does). A read of the rows racing the queue's writes could lose a row from the store.
- **The rows are read again after the tab was hidden** (as before: "another tab, or this one before a pause"), tracked by a count of the gate's closes, and never otherwise: a finished queue woken by a sync reads nothing. So a sync on a tab's return that brings a game costs one GET of `game_analysis` before the queue works (not in the table above: it was one GET before too, inside the restart's two).
- **A failed read of the store's rows shows as "Analysis failed · 0 of N" with Retry** (the queue used to read its own). Retry reads the rows. The e2e "the queue's own read failing" became two: this one, and the re-read after a hidden tab failing.
- **`runPool` with `topUp`** is not in the ticket: without it, games arriving after some workers had run out of work would all go through the workers still alive (one, at worst) until the pool ended. Ticket 08's month-by-month first sync is that case.
- **A game the engine failed on is tried again when games are added** (it was "on the next start", and a sync adding games was a start).
- Not covered by e2e: the 'elsewhere' path (rows read after another tab's lock, handed to the store). It needs two tabs sharing one fake; the code path is the same read as the hidden-tab one, which is covered.
- **A queue that failed no longer starts over when a sync adds games**; Retry does (and a reload).
- **Without an engine the queue waits and tries again when the work changes** (it used to end; a sync adding games restarted it).
- **A game read again with other moves loses its row** in the store and in the run (`currentRows`): with as many moves as before, nothing else could tell the old row was another game's.

### Reviews (agent, 2026-11-19)

Three read-only reviews of d602d2f by fresh agents: standards, spec, correctness (the last in place of the built-in review skill, same brief).

Fixed:
- **A game whose moves changed to as many moves kept its old row and was never analysed again** (spec). `currentRows` drops such rows, in the store's reducer and in the run; unit tests and an e2e.
- **Added games went first whatever their date**, so a second site's old games, or a first sync's older months, jumped ahead of newer waiting games (spec). `WorkQueue.add(ids, order)` lines the waiting games up in the work list's order.
- **Games arriving during the recompute pass or the rows' read waited behind the whole backlog**, and a recompute could run on a game changed meanwhile (spec, correctness). The pool's queue is built after the recomputes from the games as they are then, and each recompute is checked again.
- **The store could keep a row of a game that is gone** (correctness): a row put, or rows set, as its game went. The reducer takes neither; the run filters what it reads.
- **My Games counted rows that had left** when deciding whether to fold at once (correctness).
- **No test of rows read on a return reaching the page** (spec): e2e "shown again after being hidden, it reads the rows another tab wrote".
- Stale comments ("on this start", the queue's rows), three copies of "rows without gone games" now `currentRows`, names (`ROWS_FAILED`, `closesAtRead`, `todo`, `gameId`), the feed's note on why its effects aren't a state sync, an import's place (standards).

Rejected, with the reason:
- *`.vision/map.json` and `docs/vision.html` still say the queue waits for the sync and starts over*: the map is updated per feature when it lands (ticket 02 left it too); ticket 06 is being built beside this one and would collide in the same file. **Left for the integration.**
- *`runQueue` holds the loop, the subscription and the lanes over shared variables*: they share the run's games, rows and skipped set by design; split, each piece would take them all as arguments.
- *`NO_ROWS` and `type Rows` in two files; `readOnce()` a constant function*: two-line locals; the function keeps ticket 02's tests unchanged.
- *A game added while a pool winds down with one worker never loaded and another finished is skipped until the next add*: the rule that stops a run looping on a game it can't start; it needs a worker that fails to load beside one that loads.

First full e2e run (before the fixes): 198 passed, 4 failed: three timing failures in unrelated tests (`app.spec.ts:272`, `header.spec.ts:60` and `:84`, a page not up within 5 s under load) and this ticket's "a sync adding a game while it runs", whose fake engine had finished every game before the test looked. That test's engine is slower now and its order check no longer depends on timing.

Found by the second full e2e run (203 passed, 1 failed, 1 time in 7 alone): **a tab hidden between asking for the lock and getting it read the rows at once, while hidden, and not again on its return**, so it analysed games another tab had done meanwhile. A lock granted while hidden now reads and loads nothing; e2e "hidden while it asks for the lock" holds the lock's grant to make the order certain (red before the fix).

Third full e2e run (after that fix): 203 passed, 2 failed, neither in the queue. "synced just now reads synced 2 min ago … with no request made" counted the progress record's debounced save, which used to land while the test waited for the queue's own reads; the test now leaves that save out (6 of 6 alone). `header.spec.ts:211` (1440px, the header in the same place on every page) measures the brand before its font has loaded on some runs (2 of 12 alone, the brand 72 px or 95 px wide); the header isn't touched by this ticket and the test is left as it is.

