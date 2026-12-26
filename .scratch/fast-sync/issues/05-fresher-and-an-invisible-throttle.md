# 05: Fresher: stale after 2 minutes, a 10-second throttle nobody sees

Status: ready-for-human

Blocked by: 02 (a visit must be cheap in the browser first), 04 (and on the server)

Size: S–M

## Spec

`.scratch/fast-sync/spec.md` ("5. Fresher, with an invisible throttle"); decisions.md; ADR 0010 (amends ADR 0004's 15 minutes and one minute).

## What to build

A game you just played is there when you come back to the tab, and the throttle never shows.

- A site is stale after 2 minutes (page load, sign-in, tab return). The throttle is 10 seconds. One constant each in the sync module; the Profile view's copy of the throttle constant and the e2e fake use them.
- The throttle is per connection: a call works every connection that didn't sync within 10 seconds; `skipped` is true only when none was worked. A never-synced connection is always worked.
- Every attempt is stamped at its start in `connections.last_attempt_at` (migration 0005; the owner's decision of 2026-11-19, in place of `attemptedAt` in the cursor). A connection whose last attempt failed (its error is set) is held back 3 seconds from that attempt, not 10. Re-read the failure path as `fix/silent-errors` left it: a failed sync must still not move `last_synced_at`.
- Text: a throttled answer is treated as fresh and shows nothing. Remove "Another site synced under a minute ago; this one starts in N s.", "A sync ran less than a minute ago; Retry in a minute." and "Synced less than a minute ago."; the Profile tile's wait-out timer and `syncWait` go if nothing uses them. "No new games.", "N new games." and the failure messages with Retry stay.
- Fix the texts that state the old numbers (the signed-out line on My Games says games sync "once a day besides", which ADR 0004's 2026-11-11 addendum removed: drop that clause).

## Acceptance criteria

- [x] Unit (`src/games/sync.test.ts`): stale at 2 min 1 s, not at 1 min 59 s, for the visit and the tab return.
- [x] `api/sync.test.ts`: two connections, one synced 5 s ago and one never: the call works only the second, `skipped` false. Both synced 5 s ago: `skipped` true, no site request. One synced 11 s ago: worked.
- [x] `api/sync.test.ts`: a site that failed 1 s ago is not requested; 4 s after the failure it is; a success after it clears the error.
- [x] Playwright (page clock): a tab hidden and shown 3 minutes after its sync posts one sync; shown after 1 minute, none.
- [x] Playwright: connecting Chess.com seconds after Lichess synced syncs it at once; no text containing "starts in" or "Retry in a minute" appears; Refresh pressed twice within 10 s shows no error and no countdown.
- [x] Playwright: a failed sync shows its message and Retry; Retry a few seconds later syncs.
- [x] Before/after in `## Comments`: the two constants, the three texts removed, and the site requests made when Retry is pressed 1 s and 4 s after a failure.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/sync.ts` (+ test), `api/_lib/sync.ts`, `api/sync.test.ts`, `src/account/profileView.ts` (+ test), `src/account/visitSync.ts`, `src/components/ProfilePage.tsx`, `src/components/GamesPage.tsx`, `e2e/fakes/account.ts`, `e2e/games.spec.ts`, `e2e/profile.spec.ts`, `e2e/account.spec.ts`.

## Tests

Vitest for the rules; Playwright with `page.clock` for the timing and the texts.

## Comments

### Built (agent, 2026-11-19, branch `fs/05-fresher`)

**For the owner: apply `supabase/migrations/0005_last_attempt.sql` (`npx supabase db push`) before this branch is used against the real project.** Until then the sync works (the server leaves the stamp out; the browser reads the connections a second time without the column), but a failing site has no attempt time and is retried on every load, as before.

**The rules as built** (`src/games/sync.ts`, shared by the server, the browser and the e2e fake):

- Stale: a visit, sign-in or tab return syncs when some site was last tried over 2 minutes ago or never (`VISIT_SYNC_AFTER_MS`, `lastTried`: its `last_synced_at`, or its `last_attempt_at` while its last attempt failed).
- Throttle, per connection (`syncHeld`, `SYNC_THROTTLE_MS` 10 s): a call works every connection not held and returns the held ones as they are; `skipped` only when it worked none. Never synced and not failed: always worked. Synced: held 10 s from the later of its sync and its last attempt's start.
- Failure: `last_synced_at` and the cursor's place stay; the cursor counts `failures`; the site is held `failureHoldMs` from `last_attempt_at`: 3 s, 6, 12, 24, 48, 96, then 2 minutes. A sync that works drops the count and the error.
- A failure stamps `last_attempt_at` again as it is recorded, so the hold runs from the failure itself.
- The server stamps `last_attempt_at` before it asks a site (one more database round trip per site worked: a nothing-new sync of two sites is 7 round trips, was 5).

**Before → after**

| | before (0093447) | after |
| --- | --- | --- |
| Stale after (`VISIT_SYNC_AFTER_MS`) | 15 minutes | 2 minutes |
| Throttle | 60 s per account (`USER_SYNC_THROTTLE_MS`, and Profile's copy `SYNC_THROTTLE_MS`) | 10 s per connection (`SYNC_THROTTLE_MS`, one constant; Profile's copy and `syncWait` are gone) |
| Site requests, Retry 1 s after a failure | 1: a failure left `last_synced_at`, the only thing the throttle read, so every call asked the site again (at 0093447 `api/sync.test.ts` retries at the failure's own instant and asserts the site's answer) | 0 (`api/sync.test.ts`, "a site that failed 1 s ago is not requested…") |
| Site requests, Retry 4 s after a failure | 1 | 1 (the same test); after a second failure in a row the next is taken 6 s on, and so on up to 2 minutes |
| A failing site on page load | synced again on every load | again 2 minutes after its last attempt |

The "before" site requests are read from the code and the base's tests, not run again; the "after" numbers are asserted.

**Texts removed:** "Another site synced under a minute ago; this one starts in N s." (with the tile's wait-out timer), "A sync ran less than a minute ago; Retry in a minute." and "Synced less than a minute ago." A throttled answer shows nothing. Also dropped: "and once a day besides" from My Games' signed-out line.

**Tests.** Vitest: `src/games/sync.test.ts` (stale at 2 min 1 s and not at 1 min 59 s for the visit and the return; the throttle; the failure hold and its doubling), `api/sync.test.ts` ("the throttle, per connection": the ticket's cases, the doubling, a database without the column, a null column, a stamp that fails otherwise). Playwright: `e2e/games.spec.ts` (the tab's return at 1 and 3 minutes with the page clock; Refresh twice within 10 s; the signed-out line), `e2e/profile.spec.ts` (Chess.com connected 3 s after Lichess synced; the failed sync and its Retry at 1 s and 4 s; a failed site left alone by a page load; a database from before 0005). The e2e fake runs `syncHeld` itself (`syncThrottle: 'on'`; off by default as before).
