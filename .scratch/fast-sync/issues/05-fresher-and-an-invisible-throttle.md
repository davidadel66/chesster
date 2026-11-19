# 05: Fresher: stale after 2 minutes, a 10-second throttle nobody sees

Status: ready-for-agent

Blocked by: 02 (a visit must be cheap in the browser first), 04 (and on the server)

Size: S–M

## Spec

`.scratch/fast-sync/spec.md` ("5. Fresher, with an invisible throttle"); decisions.md; ADR 0010 (amends ADR 0004's 15 minutes and one minute).

## What to build

A game you just played is there when you come back to the tab, and the throttle never shows.

- A site is stale after 2 minutes (page load, sign-in, tab return). The throttle is 10 seconds. One constant each in the sync module; the Profile view's copy of the throttle constant and the e2e fake use them.
- The throttle is per connection: a call works every connection that didn't sync within 10 seconds; `skipped` is true only when none was worked. A never-synced connection is always worked.
- Every attempt writes `attemptedAt` (ms) into the connection's cursor. A connection whose last attempt failed (its error is set) is held back 3 seconds from that attempt, not 10. Re-read the failure path as `fix/silent-errors` left it: a failed sync must still not move `last_synced_at`.
- Text: a throttled answer is treated as fresh and shows nothing. Remove "Another site synced under a minute ago; this one starts in N s.", "A sync ran less than a minute ago; Retry in a minute." and "Synced less than a minute ago."; the Profile tile's wait-out timer and `syncWait` go if nothing uses them. "No new games.", "N new games." and the failure messages with Retry stay.
- Fix the texts that state the old numbers (the signed-out line on My Games says games sync "once a day besides", which ADR 0004's 2026-11-11 addendum removed: drop that clause).

## Acceptance criteria

- [ ] Unit (`src/games/sync.test.ts`): stale at 2 min 1 s, not at 1 min 59 s, for the visit and the tab return.
- [ ] `api/sync.test.ts`: two connections, one synced 5 s ago and one never: the call works only the second, `skipped` false. Both synced 5 s ago: `skipped` true, no site request. One synced 11 s ago: worked.
- [ ] `api/sync.test.ts`: a site that failed 1 s ago is not requested; 4 s after the failure it is; a success after it clears the error.
- [ ] Playwright (page clock): a tab hidden and shown 3 minutes after its sync posts one sync; shown after 1 minute, none.
- [ ] Playwright: connecting Chess.com seconds after Lichess synced syncs it at once; no text containing "starts in" or "Retry in a minute" appears; Refresh pressed twice within 10 s shows no error and no countdown.
- [ ] Playwright: a failed sync shows its message and Retry; Retry a few seconds later syncs.
- [ ] Before/after in `## Comments`: the two constants, the three texts removed, and the site requests made when Retry is pressed 1 s and 4 s after a failure.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/sync.ts` (+ test), `api/_lib/sync.ts`, `api/sync.test.ts`, `src/account/profileView.ts` (+ test), `src/account/visitSync.ts`, `src/components/ProfilePage.tsx`, `src/components/GamesPage.tsx`, `e2e/fakes/account.ts`, `e2e/games.spec.ts`, `e2e/profile.spec.ts`, `e2e/account.spec.ts`.

## Tests

Vitest for the rules; Playwright with `page.clock` for the timing and the texts.
