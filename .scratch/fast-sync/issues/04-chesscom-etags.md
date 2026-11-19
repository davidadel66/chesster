# 04: Chess.com ETags: only fetch what changed

Status: ready-for-agent

Blocked by: 01 (the reader it restructures; the round-trip log)

Size: M

## Spec

`.scratch/fast-sync/spec.md` ("4. Chess.com ETags"); decisions.md; ADR 0010.

## What to build

A Chess.com sync with nothing new is the archives list and one "not modified".

- `ChesscomCursor.etags`: each month's ETag by `'YYYY/MM'`, kept only for the months a later sync can read (from `lastMonth` on, at most three), stored and sent verbatim.
- A month with a stored ETag is requested with `If-None-Match`. 304: skipped, nothing parsed. 200: the stored-id check, the new games, and its `ETag` header replaces the stored one.
- An ETag is written only when the month was read to its end (not cut by the per-sync game cap) and the games were saved, in the same connection write as the cursor. A failed sync keeps the old ETags.
- No conditional request on a first sync, on the re-read (overwrite), or for a month without an entry. A 200 with no `ETag` header stores none.
- The archives list is fetched plainly. Requests stay serial. Lichess is untouched.

## Acceptance criteria

- [ ] `api/sync.test.ts` (the fake fetch records URLs and request headers): after one sync of the current month, the next makes 2 requests to Chess.com (the list; the month with `If-None-Match` equal to the stored ETag), the fake answers 304, no game row is written and the only database write is the connection.
- [ ] A changed month (the fake answers 200 with a new ETag and one more game): one game added, the stored ETag replaced.
- [ ] The game cap cutting a month short stores no ETag for it; the next sync reads it plainly and adds the rest.
- [ ] A failed save of the games leaves the cursor and its ETags as they were (as `fix/silent-errors` leaves the failure path).
- [ ] The re-read (a cursor behind `SUMMARY_VERSION`) sends no `If-None-Match`.
- [ ] At a month's turn, the sync asks the previous month conditionally and the new month plainly, and prunes entries older than the window.
- [ ] Unit: the cursor's ETag rules as pure functions in the sync module (which to send, which to keep).
- [ ] Before/after in `## Comments`: site requests and PGNs parsed on a nothing-new sync; database round trips; `npm run bench-sync -- --month` (a month where every game is stored: the 200 path's CPU, which ticket 01 already cut, against the 304 path's zero).
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/chesscom.ts` (+ test), `src/games/sync.ts` (+ test), `api/_lib/sync.ts`, `api/sync.test.ts`, `scripts/bench-sync.ts`.

## Tests

Vitest only (no UI change). The fake fetch must honour `If-None-Match` in the tests that need a 304; never call Chess.com.

## Notes

Chess.com's API: every response has `ETag` and `Last-Modified`; serial access is unlimited, parallel requests may get 429 (https://www.chess.com/news/view/published-data-api).
