# 04: Chess.com ETags: only fetch what changed

Status: ready-for-human (built on `fs/04-etags`; left for a human: the merge into `feat/fast-sync`. Built as specified; see Comments for the numbers and two small deviations)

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

- [x] `api/sync.test.ts` (the fake fetch records URLs and request headers): after one sync of the current month, the next makes 2 requests to Chess.com (the list; the month with `If-None-Match` equal to the stored ETag), the fake answers 304, no game row is written and the only database write is the connection.
- [x] A changed month (the fake answers 200 with a new ETag and one more game): one game added, the stored ETag replaced.
- [x] The game cap cutting a month short stores no ETag for it; the next sync reads it plainly and adds the rest.
- [x] A failed save of the games leaves the cursor and its ETags as they were (as `fix/silent-errors` leaves the failure path).
- [x] The re-read (a cursor behind `SUMMARY_VERSION`) sends no `If-None-Match`.
- [x] At a month's turn, the sync asks the previous month conditionally and the new month plainly, and prunes entries older than the window.
- [x] Unit: the cursor's ETag rules as pure functions in the sync module (which to send, which to keep).
- [x] Before/after in `## Comments`: site requests and PGNs parsed on a nothing-new sync; database round trips; `npm run bench-sync -- --month` (a month where every game is stored: the 200 path's CPU, which ticket 01 already cut, against the 304 path's zero).
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/chesscom.ts` (+ test), `src/games/sync.ts` (+ test), `api/_lib/sync.ts`, `api/sync.test.ts`, `scripts/bench-sync.ts`.

## Tests

Vitest only (no UI change). The fake fetch must honour `If-None-Match` in the tests that need a 304; never call Chess.com.

## Notes

Chess.com's API: every response has `ETag` and `Last-Modified`; serial access is unlimited, parallel requests may get 429 (https://www.chess.com/news/view/published-data-api).

## Comments

### Built (agent, 2026-11-19, branch `fs/04-etags`)

**What changed.** `ChesscomCursor.etags` (additive; a cursor without it works as before). `chesscomPlan` hands the reader the ETags to ask with: the cursor's on a later sync, none on a first sync or the re-read. `readChesscom` (`src/games/chesscom.ts`; it replaces `fetchChesscomGames`) asks a month that has an entry with `If-None-Match`, skips it on a 304, and reports for every month it asked the ETag that now holds: the response's on a 200, the one sent on a 304, none when the response had no `ETag` or the game cap cut the month short. `advanceChesscom(now, cursor, read)` merges that into the cursor's entries, drops the months with none, and keeps only entries from the new `lastMonth` on (three at most). `syncConnection` calls it on the success path only, so the ETags go out in the cursor's own connection write after the games are saved; the failure path is untouched (the old cursor, ETags included, and `last_synced_at` stay). The archives list is asked plainly, requests stay serial, Lichess is untouched.

**Before → after, a sync with nothing new** (one Chess.com connection, the current month holding 2 games, both stored; "after" is asserted in `api/sync.test.ts` with the fake fetch and the fake database's log, "before" is the same test's first, plain read and ticket 01's baseline test):

| | before (3aaf632) | after |
| --- | --- | --- |
| Requests to Chess.com | 2: the list (200), the month (200) | 2: the list (200), the month with `If-None-Match` (304) |
| Body bytes served by the fake site | 773: the list (70) + the whole month (703) | 70: the list; the month's body is 0 |
| Month rows decoded / PGNs read / plies replayed | every row / 0 (ticket 01) / 0 | 0 / 0 / 0 |
| Database round trips | 4: connections read, stored ids (2 pages), connection write | 4, the same; the one write is the connection, no game row |

A sync with new games in the current month: 2 requests both before and after (the list; the month, now sent with `If-None-Match` and answered 200 with the new ETag, which replaces the stored one). At a month's turn: 3 (the list; the new month plainly; the previous month conditionally, 304).

**`npm run bench-sync -- --month`** (Apple M3 Pro, Node 24.2; the fixture's 244 games as one month, all stored; the fake site answers at once, so this is the reader's CPU only; median of 5):

| month asked | requests | month bytes | ms |
| --- | ---: | ---: | ---: |
| plainly (200), as before this ticket | 2 | 565,678 | 1.4 |
| with its ETag (304) | 2 | 0 | 0.0 |

The CPU was already small after ticket 01 (decoding the JSON and a set lookup per row); what the 304 removes is the half-megabyte download from Chess.com, which an offline bench can't time.

**Edge cases tested.** A cursor from before ETags (plain read, ETag kept from then on); a 200 with no `ETag` (none stored, a stale one dropped); the cap cutting a month short (no entry, plain read next time, the rest added, then a 304); a failed save of the games (cursor and ETags as they were; the retry sends the old ETag and gets the game); a month failing after another was read (nothing saved, no partial ETag); the re-read (no `If-None-Match` on any request); a month's turn (previous month conditional, new month plain, old entries pruned); a 304 for a month asked plainly (a failed sync, "Chess.com did not answer", never an empty month).

**Deviations (small; say if either should go the other way).**
- A month whose last unstored game is exactly the one that fills the cap is treated as cut short (no ETag), though it was read to its end: one plain read more, never a lost game.
- The first sync and the re-read send no ETag but do remember the ones they receive for months read to their end; that is what makes the very next sync a 304 (the first acceptance criterion needs it).

**Not changed, noticed.** `advanceChesscom` still sets `lastMonth` to the current UTC month whatever was read, so "at most three" entries is in practice one (the current month).

### Review (agent, 2026-11-19)

One independent read-only review of the commit (correctness, spec, standards). It found no path that stores an ETag for a month whose games were not all seen and saved (the cap, a failure between months, a failed save, the re-read, a reconnect, an unasked 304), and every acceptance criterion covered by a test.

Fixed:
- **Stored `etags` that aren't validators** (the cursor is jsonb: a null, a number, an empty string) were sent as `If-None-Match` and could survive the merge. Only non-empty strings are sent or kept now; a non-object `etags` reads as none. Tested.
- `fetchChesscomGames` had no caller left but tests: removed, the tests call `readChesscom`.
- The archives list's answer is narrowed, not cast.
- The comments no longer suggest three entries are kept in practice.

Known, accepted:
- **A 304 also skips games that matched no opening.** They were never stored, and a plain read used to walk them again every sync, so a deploy that adds an opening or changes a trunk without a version bump would pick them up; now only if the month changes again. Ticket 06's `WINDOW_VERSION` is the answer the spec already gives (the window re-read sends no ETag).
- The "newest three" rule can only be reached with months ahead of the clock, which is how the unit test covers it.

**Checks.** `npm run lint`, `npm run build`, `npm test` green; the full e2e suite (190 tests) passed on the first commit, before the review's fixes, which touch no code the browser runs differently.
