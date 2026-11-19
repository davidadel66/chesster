# 03: The analysis queue keeps going

Status: ready-for-agent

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

- [ ] Playwright (fake engine): with `syncHold` set and unanalysed games stored, an analysis row is written while the sync is still held.
- [ ] Playwright: a sync that adds a game while the queue runs makes no GET of `/rest/v1/game_analysis`, and the queue's total goes up by one without its done count dropping; the new game's row is written before the older waiting games' rows.
- [ ] Playwright: a visit makes exactly one GET each of games and analyses in total (the queue's own reads are gone).
- [ ] Playwright: after the queue has finished, a sync adding a game gets that game analysed without a reload.
- [ ] Playwright: disconnecting a site mid-run writes no row for its games afterwards.
- [ ] Unit: the delta function (added, moves changed, removed, unchanged; bot games and games without moves never added) and the work queue's add (newest first, no duplicates) and remove.
- [ ] The existing analysis e2e (`games-stages`, `games-book`, the pause and lock cases) pass unchanged in meaning.
- [ ] Before/after in `## Comments`: reads of games and analyses after a sync that adds a game; whether a row is written while the sync is held.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/account/analysisQueue.ts`, `src/analysis/pool.ts` (+ test), `src/analysis/queue.ts` (+ test, the delta), `src/account/accountData.ts`, `src/account/connections.ts`, `src/account/visitSync.ts`, `src/Root.tsx`, `src/components/GamesPage.tsx`, `e2e/fakes/account.ts`, `e2e/fakes/analysis.ts`, `e2e/games*.spec.ts`.

## Tests

Vitest for the pure parts; Playwright with the fake engine for the behaviour.
