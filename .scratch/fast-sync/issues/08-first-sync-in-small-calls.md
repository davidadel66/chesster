# 08: A first sync in small calls, with progress

Status: ready-for-agent

Blocked by: 04 (the month reader and the ETag rule), 05 (the per-connection throttle), 07 (games in the answer)

Size: L (server and client; if the context runs short, land the server protocol with its Vitest first, then the client loop and Playwright, as two commits)

## Spec

`.scratch/fast-sync/spec.md` ("8. A first sync in small calls"); decisions.md; ADR 0010.

## What to build

Connecting a site shows your newest games within a couple of seconds and the rest month by month, with one short progress line. No call is long.

- The request is unchanged. Each call does one unit of work per connection: a pending backfill chunk if the cursor has one, else the incremental sync. The answer adds `more` (a backfill is still pending somewhere) and, on each connection, `next` (the month, `'YYYY/MM'`, its next chunk will read).
- Chess.com: a chunk is one month. The first call reads the archives list and the newest month in the window and writes `lastMonth` and `backfill: { before, floor, left, overwrite? }`; each later call reads the list and the newest month older than `before` and not below `floor`. It ends when no such month is left or 500 games were found. A month read to its end records its ETag only if it is one a later sync can read (ticket 04's rule).
- Lichess: a chunk is up to 100 games, newest first. The first call moves `since` to the newest game as today and, if 100 came back, writes `backfill: { until, floor, left }`; each later call asks between `floor` and `until`. It ends on a short page or at 500.
- `last_synced_at` is written when the backfill ends. Until then the connection reads as never synced: every visit is due, and the throttle never holds a chunk back.
- Inserts ignore duplicates; a chunk run twice adds nothing. A failed chunk sets the connection's error and leaves the cursor at that chunk; the stored games stay; the other connection carries on.
- The re-read (ticket 06's fallback and `WINDOW_VERSION`) runs through the same chunks with `overwrite`.
- Client: `syncNow` loops while `more` (at most 40 calls; it stops on an error or a sign-out), applying each answer to the store, and reports the month in flight. The Refresh button and the Profile tile read "Syncing · Oct 2026" for backfill calls and "Syncing…" otherwise. `added` is summed for Refresh's notice. No other new text.

## Acceptance criteria

- [ ] `api/sync.test.ts`: a new Chess.com connection with 13 months in the window takes 13 calls; each makes 2 site requests (the list, one month), newest month first; each answer's `games` are that month's; `more` is true until the last; `next` names the following month; after the last, `backfill` is gone, `last_synced_at` is set and a further call is an ordinary (throttled or incremental) sync.
- [ ] Lichess with 250 games in the window: 3 calls of at most 100, the second and third bounded by `until`; `since` ends at the newest game.
- [ ] The 500-game limit ends the backfill early on both sites.
- [ ] A chunk replayed (the cursor put back one step) adds 0 games and leaves the table unchanged.
- [ ] Month 5 failing: months 1–4 stored, the error on the connection, `backfill.before` unchanged, `last_synced_at` unset; the next call reads month 5.
- [ ] Two connections, one mid-backfill and one synced 5 s ago: the call works only the first and is not `skipped`.
- [ ] An old client (one call per visit) still completes over repeated calls: covered by the server tests above making single calls.
- [ ] Unit: the backfill plans and cursor moves as pure functions in the sync module.
- [ ] Playwright (the fake's `/api/sync` scripted with chunks and a per-call hold): the first chunk's games are on My Games while the second call is held; the button reads "Syncing · {month}" for the held call; when the last lands the status reads "synced just now" and Refresh's notice counts every game; no GET of `/rest/v1/games` after the first.
- [ ] Playwright: the Profile tile shows the same line while connecting Chess.com; closing and reopening the page mid-way carries on (the visit is due) and finishes.
- [ ] Before/after in `## Comments`: site requests in the longest single call of a 13-month first sync (14 → 2), the number of calls, and how many games are visible after the first.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/sync.ts` (+ test), `src/games/chesscom.ts`, `src/games/lichess.ts` (+ tests), `api/_lib/sync.ts`, `api/sync.test.ts`, `src/account/connections.ts`, `src/account/visitSync.ts`, `src/account/accountData.ts`, `src/components/GamesPage.tsx`, `src/components/ProfilePage.tsx`, `e2e/fakes/account.ts`, `e2e/games.spec.ts`, `e2e/profile.spec.ts`.

## Tests

Vitest for the protocol (the largest part); Playwright for the page. Never call Lichess or Chess.com.

## Notes

- 100 Lichess games a call is an estimate (about 5 seconds at the export's unauthenticated pace). Keep it one constant; the owner measures it in production.
- After this ticket `maxDuration` could come down from 60 s; leave it.
