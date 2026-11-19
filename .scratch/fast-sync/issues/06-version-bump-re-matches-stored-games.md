# 06: A version bump re-matches stored games

Status: ready-for-human (merged into `feat/fast-sync`; the owed Playwright case was written with ticket 07 on `fs/07-answer`, see the last comment)

Blocked by: 01 (the single-walk matcher), 02 (`changed` in the answer and the store reading on it)

Size: M

## Spec

`.scratch/fast-sync/spec.md` ("6. A version bump re-matches stored games"); decisions.md; ADR 0010.

## What to build

When the app changes how it matches games (`SUMMARY_VERSION` goes up), your stored games are re-matched on the server from their stored moves. No site is asked for them again.

- For a connection whose cursor is behind `SUMMARY_VERSION`: read its stored games (id and summary, paged), rebuild each from its summary (side, moves, result, played at, speed, clock, ratings), detect its opening again from the moves and match it; upsert the rows whose summary changed in one write; set the cursor's version. Then the normal incremental sync runs in the same call.
- Trees are loaded lazily, once per opening the games resolve to, through the function's `loadTree`.
- A stored game that now matches no opening is left exactly as it is.
- Fallback: if any stored game of the connection inside the first-sync window (a year) has no moves, that connection takes today's path once (the window re-read, overwriting).
- `WINDOW_VERSION` (cursor `windowVersion`; absent counts as current) triggers the window re-read on its own; it is defined at its first value and not bumped here.
- The answer's `changed` counts the rewritten rows. Bot games are not touched.
- This ticket does not bump `SUMMARY_VERSION`; its tests set a cursor behind it.

## Acceptance criteria

- [ ] `api/sync.test.ts`: a Lichess connection behind the version with stored games (with moves): the only Lichess request is the incremental one (`since` = the cursor's, the later-sync cap); every stored summary equals what the matcher gives today; the cursor has the new version; `changed` is the number rewritten, `added` 0.
- [ ] The same for Chess.com: the archives list and the cursor's months only, no year of months.
- [ ] A stored summary given a stale match (another `inBookPlies`, another `openingId`) is corrected; one that already matches is not rewritten (not in `changed`).
- [ ] A game whose moves match no opening now is unchanged in the table.
- [ ] A stored game without moves inside the window sends that connection down the re-read (the first-sync window requested, rows overwritten); one older than the window doesn't.
- [ ] A cursor behind `WINDOW_VERSION` re-reads the window; an absent `windowVersion` doesn't.
- [ ] A failed write leaves the cursor's version as it was, so the next sync re-matches again.
- [ ] The existing re-import tests are updated to the new rule, not deleted: the "from before game analysis" cases now cover the fallback.
- [ ] Before/after in `## Comments`: site requests on a bump sync for each site (Chess.com: 14 → 2 on the test's fixture); database round trips; `npm run bench-sync -- --rematch` for 500 stored games.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/sync.ts` (+ test), `src/games/import.ts`, `src/games/match.ts`, `api/_lib/sync.ts`, `api/sync.test.ts`, `scripts/bench-sync.ts`.

## Tests

Vitest only. The client already reads the games again on `changed` (ticket 02); one Playwright case: a sync answering `changed: 1` updates a game's book depth on the page.

## Comments

### Built (agent, 2026-11-19)

**How the two versions work.** A cursor behind `SUMMARY_VERSION` owes the re-match: the sync reads the connection's stored games once (id and summary, paged with the exact count, in place of the ids-only read), matches each again from its stored moves (`rematchAll` in `src/games/import.ts`, on `walkStored` in `src/games/match.ts`: the opening detected again from the moves, each opening's tree loaded once, the game played only as far as its book), upserts the summaries that differ in one write and takes the version. The ordinary sync then runs in the same call from the cursor's place. A cursor behind `WINDOW_VERSION` (1, cursor `windowVersion`, absent = current, written by every sync that worked) owes the site's re-read: the first-sync window again, overwriting. Not bumped here, nor is `SUMMARY_VERSION`. A cursor behind both does both, each rewritten game counted once.

**Fallback.** `rereadNeeded`: a stored game inside the first-sync window (365 days) without moves sends that connection to the re-read instead of the re-match, once. A moveless game older than the window doesn't.

**Same summaries.** `api/sync.test.ts` runs the same stale table down both paths, for both sites, over the bench's seeded sample: the rows and the cursor end identical, and equal to what a first sync stores. `src/games/import.test.ts` checks `rematchAll` against `matchAll` on the same games (nothing to rewrite; a stale verdict corrected to exactly the site read's summary, whatever the key order jsonb hands back).

**Before / after, a sync after a version bump.**

Asserted in `api/sync.test.ts` (the sample, 13 months of archives): Chess.com 14 site requests (the list and 13 months) → 2 (the list and the cursor's month); Lichess 1 request for the window (`max` 500) → 1 for what is new (`since` the cursor's, `max` 100). Database round trips: 4 either way when something changed (connections, the stored games, the games write, the connection), 3 when the re-match finds nothing to rewrite.

`npm run bench-sync -- --rematch [--stored n]`: the function's `syncUser` over the fake database and a fake site, every stored game stale, the fixture spread over 360 days; median ms of 5; the fakes answer at once, so the ms are CPU and the saved network time is on top.

| site | stored | path | site requests | site bytes | rewritten | ms |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Chess.com | 250 | read again (before) | 10 | 1,253,179 | 166 | 467.5 |
| Chess.com | 250 | re-matched | 2 | 92,877 | 250 | 89.7 |
| Lichess | 250 | read again (before) | 1 | 242,171 | 166 | 468.4 |
| Lichess | 250 | re-matched | 1 | 0 | 250 | 86.1 |
| Chess.com | 500 | read again (before) | 6 | 1,359,468 | 166 | 464.3 |
| Chess.com | 500 | re-matched | 2 | 178,391 | 500 | 183.0 |
| Lichess | 500 | read again (before) | 1 | 245,442 | 166 | 452.3 |
| Lichess | 500 | re-matched | 1 | 0 | 500 | 173.2 |

The re-read stops at 500 games read, so it brought only 166 of the stored games up to date; the re-match reaches all of them. The Chess.com bytes left are the current month read plainly (the bench cursor holds no ETag; with one it is a 304).

**Analysis rows.** A re-match changes only a game's verdict (opening, book depth, exit), never its moves, so the stored evals and best moves stay valid and no engine work is redone. A row whose `stages.book` no longer equals the game's book depth is derived again by the queue's existing recompute pass (`workList`), without the engine. On this branch the queue starts over only when a sync added games, so after a re-match (`changed` > 0, `added` 0) the page reads the games again at once but book figures taken from the analysis rows follow at the queue's next start (the next load). Ticket 03's queue, which listens to the store, makes that immediate.

**Deviations.**
- **The Playwright case is not written** ("a sync answering `changed: 1` updates a game's book depth on the page"). The page's book depth comes from the analysis rows, so it needs the queue to react to a changed game (ticket 03, in progress in `src/account` and `e2e/`, which this branch was told not to touch). To add once 03 is merged.
- **The cursor keeps the new summary version when the site fails after a saved re-match** (its place on the site, `last_synced_at` and `last_error` are as the silent-errors fix has them). Otherwise a site that keeps failing would re-read every summary on each sync.
- `lichessPlan`/`chesscomPlan` take `reread` (default: the cursor's window version), since the fallback is decided from the stored games, not the cursor.
- A reconnect over a cursor that owed the re-match still writes `{}` (owing it), as before.

**Known, as the spec has it.** In the fallback the re-read replaces the re-match, so stored games with moves that the site doesn't send again (older than a year, past the 500) keep their old match until the next bump. Running the re-match in the fallback too would close that; say if wanted. `.vision/map.json` still names `reimportDue` (now `rematchDue`), with the other fast-sync symbols it hasn't caught up on.

### Review (agent, 2026-11-19)

One independent read-only review (correctness, spec, standards): no must-fix; every acceptance criterion but the Playwright case covered by a test.

Fixed:
- A stored row whose summary can't be read (null, no numeric time) threw and would have blocked that connection's sync for good; such a row is now left as it is. Tested.
- Added a test where the sync after the re-match adds a game in the same call.
- Two stale comments.

Not changed: the fallback replacing the re-match (above); no bound on the summaries read or rows written by one re-match (per the ticket; ticket 07 caps the answer); `overwrite` in the plans' result is now read only by tests; the stored-games read's failure and its paging past the row cap are untested here (same helper as the ids read, which is).

**Checks.** `npm run lint`, `npm run build`, `npm test` (2514 passed, 1 skipped) green. Full e2e on :5299 before the review's fixes: 194 passed, 3 failed under load (bots.spec.ts:92, gallery.spec.ts:607 and :678); the three passed when run alone. The fixes touch only the re-match, which no browser code calls.

### The Playwright case (agent, 2026-11-19, with ticket 07 on `fs/07-answer`)

Written now that ticket 03's queue is merged: `e2e/games.spec.ts`, "a re-matched game: a sync answering `changed: 1` moves the game’s book depth on the page, with no read, no engine and no reload". The fake's sync rewrites one stored game with a book depth two plies shorter (`pendingRewrites`) and answers `changed: 1` with the row (ticket 07). The page's stage bar for that game takes the new book share, the queue derives its analysis row again from the stored evals (one write, that game's, no engine), and no table is read again and the page doesn't load again. That the re-match asks the sites for nothing but the ordinary sync is the server's side, asserted in `api/sync.test.ts`; the browser can't see it.
