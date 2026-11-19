# Spec: Fast, seamless sync

Status: approved design (David, 2026-11-19, in the brief); tickets 01–08 in `issues/`. Decisions: [decisions.md](decisions.md). ADR: `docs/adr/0010-sync-in-small-conditional-steps.md` (amends ADR 0004). Builds on `fix/silent-errors` (a failed sync is not marked synced and is surfaced; the analysis queue's failures are no longer swallowed), which merges to master before ticket 01 starts.

## Problem Statement

Syncing my games from a connected site is slow, and the page jumps around while it happens.

- When nothing is new, a sync still takes 1–2 seconds: about 7 server round trips (the user, the connections, the stored ids twice, Chess.com's archives list, the whole current month, the connection write), then the browser reads everything again (about 9 more requests).
- When a few games are new it takes 1.5–3 seconds and the analysis of my games starts over.
- A first sync, or the sync after the app changes how it matches games (a summary-version bump), reads Chess.com's archives list and up to 13 months one after the other, parses every PGN, matches every game, and writes one large batch: an estimated 15–25 seconds in one request, with nothing on screen but "Syncing…".
- Measured locally on 244 games: 1.3 s parsing PGN, 1.6 s finding each game's opening, 1.4 s matching the 84 that matched. The matcher rebuilds the tree's index for every game and each game is replayed three times.
- The whole current Chess.com month is downloaded on every sync although Chess.com answers "not modified" in about 70 ms when asked; its PGNs are parsed before checking which games are already stored.
- The browser reads the account's games three times (Root, My Games, the analysis queue) and the analysis rows two or three times; every paged read makes one extra empty request; My Games says "Loading…" until the analysis rows land, although the games are there.
- A game I just played doesn't show when I come back to the tab (a site is only stale after 15 minutes), the once-a-minute throttle shows up as "starts in N s" and "Retry in a minute", a failed sync also arms it, and "synced 3 min ago" never moves.

## Solution

Five steps, each shippable alone, in this order:

1. **Faster matching and parsing.** The server checks which games it already has before parsing anything, replays each game once, and builds each tree's index once.
2. **A calmer page.** Root reads the account's connections, games and analysis rows once and every page uses that one copy. A sync that added nothing causes no reads. My Games shows the games before the analysis rows arrive. The analysis queue starts without waiting for the sync and takes new games on without starting over. "synced 3 min ago" ticks.
3. **Only fetch what changed.** The server remembers each Chess.com month's ETag and asks "changed since?", so a nothing-new sync is the archives list plus one 304. Then a site is stale after 2 minutes (was 15) and a sync is refused only within 10 seconds of the last one (was 60); a failed sync holds the next one back for 3 seconds only.
4. **A summary-version bump re-matches the stored games on the server from their stored moves**, with no calls to the sites.
5. **New games appear as they arrive.** The sync's answer carries the new and changed games, so the page merges them without reading again. A first sync runs in small calls, newest games first, each landing on the page as it finishes, with one short line of progress: "Syncing · Oct 2026".

Text on screen stays minimal (the owner's firm preference): no countdowns, no "retry in a minute", one progress line.

## User Stories

**Faster server work**
1. As a player, I want a sync to skip games it already stored before doing any work on them, so that a sync costs what is new, not what I have.
2. As a player, I want each game replayed once, so that a first sync of hundreds of games takes a fraction of the time.
3. As a player, I want a game that belongs to none of my openings dropped after its first few moves, so that the two thirds of my games that don't match cost almost nothing.
4. As a player, I want exactly the same games, openings and book depths as before, so that speed changes nothing I see.
5. As the owner, I want the sync function's time limit set in the repo, so that it doesn't depend on a dashboard default.

**A calmer page**
6. As a signed-in player, I want my games read once per visit, so that pages open without repeated loading.
7. As a player, I want a sync that found nothing to change nothing on screen, so that the page doesn't flicker.
8. As a player on My Games, I want my games shown as soon as they're read, so that I'm not looking at "Loading…" while analysis rows download.
9. As a player, I want nothing to claim "0 analysed" while the analysis rows are still loading, so that the numbers don't jump.
10. As a player, I want moving between My Games, Profile and the study app to read nothing again, so that navigation is instant.
11. As a player, I want "synced 3 min ago" to keep counting while the page is open, so that it's true when I look.
12. As a player, I want the bot's rating and my profile figures to follow the same games My Games shows, so that the numbers agree.
13. As a player whose read failed, I want the same Retry as today, so that a blip is recoverable.

**Analysis keeps going**
14. As a player, I want analysis to start as soon as my games are read, so that it doesn't wait for the sites.
15. As a player, I want a new game to join the analysis queue at the front, so that what I just played is analysed next.
16. As a player, I want the games being analysed to carry on when a sync lands, so that no engine work is thrown away.
17. As a player who disconnects a site mid-analysis, I want its games dropped from the queue, so that nothing is written for games I removed.
18. As a player, I want the queue's failures still surfaced (as `fix/silent-errors` made them), so that this change hides nothing.

**Only what changed**
19. As a Chess.com player with nothing new, I want the sync to be two small requests, so that it finishes almost at once.
20. As a Chess.com player with one new game, I want only the changed month downloaded and only the new game parsed, so that it's fast.
21. As a player, I want a month that failed to save never remembered as "seen", so that no game is skipped for good.
22. As a player coming back to the tab two minutes after a game, I want it synced, so that my game is there.
23. As a player pressing Refresh twice, I want no error and no countdown, so that the throttle is invisible.
24. As a player whose sync failed, I want Retry to work a few seconds later, so that a failure isn't a one-minute wait.
25. As a player connecting a second site just after the first synced, I want it to sync at once, so that I never read "starts in N s".

**Re-matching**
26. As a player, when the app's matching changes, I want my stored games re-matched without downloading them again, so that the update costs under a second, not 20.
27. As a player, I want a re-match to keep every stored game, so that an app update can't lose games.
28. As a player with very old games stored without their moves, I want those read again from the site as today, so that they still get updated.
29. As a player, I want my games' analysis recomputed only where the book depth changed, so that the engine isn't re-run.

**Games as they arrive**
30. As a player, I want a new game to appear on My Games when the sync finishes, without the list reloading, so that the page stays still.
31. As a new player connecting a site, I want my newest games on the page within a couple of seconds, so that I can start looking while the rest arrives.
32. As a new player, I want one short line saying which month is being read, so that I know it's working.
33. As a new player who closes the tab mid-way, I want the next visit to carry on where it stopped, so that nothing is redone or lost.
34. As a new player whose site fails mid-way, I want the games already stored kept and the rest retried on the next sync.
35. As a player with two tabs open, I want both to end with the same games, so that a race can't duplicate or lose any.
36. As a player on an old cached copy of the app, I want syncing to still work, so that a deploy doesn't break my tab.

## Acceptance Criteria

Each ticket reports its own before/after (see "Measurements" under Testing Decisions). Overall:

- `npm run bench-sync` (new, ticket 01) prints the CPU time to parse, detect and match the fixture games; after ticket 01 the total is at most half of master's on the same fixture, and the summaries are identical to master's.
- A nothing-new sync of one Chess.com connection makes 2 site requests (the archives list, one conditional month answered 304), parses no PGN and writes one row (the connection), asserted in `api/sync.test.ts` by counting the fake fetch's calls and the fake database's round trips (after ticket 04).
- A visit to `#/games` with a fresh site makes exactly one GET each of `connections`, `games` and `game_analysis` and no `POST /api/sync`; with a stale site, one `POST /api/sync` more and, when it adds nothing, no GET after it (Playwright, `fake.requests`; after ticket 02).
- On `#/games` with the `game_analysis` read held, the games are on the page (Playwright; after ticket 02).
- With the sync held, an analysis row is written; after a sync that adds a game, `game_analysis` and `games` are not read again and the new game's row is written (Playwright; after tickets 03 and 07).
- A tab shown again 3 minutes after its last sync syncs; after 1 minute it doesn't; a second Refresh within 10 seconds shows no countdown and no error (Playwright with the page clock; after ticket 05).
- A sync after a `SUMMARY_VERSION` bump requests nothing from a site beyond the normal incremental requests and leaves every stored game with the new match (Vitest; after ticket 06).
- A first sync of a Chess.com connection with 13 months takes 13 calls, each making 2 site requests, each answer carrying that month's games; a failure at month 5 leaves months 1–4 stored and the next call starts at month 5 (Vitest; after ticket 08).
- During a first sync the Refresh button and the Profile tile read "Syncing · Oct 2026" (the month in flight), and the first call's games are on the page while the second is held (Playwright; after ticket 08).
- `npm run lint && npm test && npm run build && npm run e2e` pass after every ticket.

## Implementation Decisions

### 1. Faster matching and parsing (ticket 01)

- **The matcher indexes a tree once.** The index of taught positions and line ends is cached per tree object (a `WeakMap`), so a warm function and a long browser session build it once per opening.
- **One replay per game.** The site readers stop replaying games: a Chess.com game's SAN moves are read out of its PGN movetext by a small tokenizer (headers, `{…}` comments, move numbers, NAGs and the result dropped; no variations exist in Chess.com's archives), a Lichess game's SAN comes as it does today. One walk in the match module then plays the SAN on one chess.js board, yielding standard UCI and, while the game is in book, position keys. The opening is decided as soon as the longest trunk's plies are played; a game in no opening stops there. A matched game is played to its end once (its moves are stored for analysis); position keys and FENs are computed only up to where the book walk stops.
- **Stored ids first.** Both readers drop games whose id is already stored before any tokenizing or replay (Chess.com's id comes from the row's URL, Lichess's is the row's id). The rated/standard/speed filter also runs before any move work.
- **Same results.** `openingOf` and `matchGame` keep their contracts (the bot game panel and the e2e fixtures call `matchGame`); they and the new walk share one core. The summaries for the fixture games are identical to master's.
- **The function's time limit.** `vercel.json` sets `maxDuration` to 60 seconds for the sync function. Vercel's current limits (https://vercel.com/docs/functions/limitations, page dated 2026-08-24): with Fluid compute, 300 s default on every plan, 300 s maximum on Hobby, 800 s on Pro. So a 15–25 s sync is not near the limit where Fluid compute is on (the default for new projects); 60 is explicit, valid with or without Fluid compute on Hobby, and four times the slowest call the design allows before ticket 08 makes every call short.
- **The bench.** `npm run bench-sync` (a `tsx` script) generates a deterministic fixture with no network and no personal data: 244 games, about a third following lines of the committed trees and then playing seeded random legal moves to 40–90 plies, the rest in other openings, as a Chess.com month (PGN with clock comments) and as Lichess NDJSON. It prints milliseconds for parse, opening detection and matching, and the total. `--games <file>` runs it on a local export instead (git-ignored).

### 2. One account store (ticket 02)

- **Shape and owner.** Root owns the account's data in one hook, `useAccountData(session)`, which replaces `useAccountGames`, the Games page's own reads and each page's `useConnections`. Its value is three independent loads plus actions:

  ```ts
  type Load<T> = { status: 'loading' } | { status: 'error'; message: string } | { status: 'done'; value: T }
  interface AccountData {
    connections: Load<Connection[]>
    games: Load<Record<string, GameSummary>>
    analysis: Load<Record<string, AnalysisRow>>
  }
  // actions: reload(part?), applySync(result), putAnalysisRow(row), setAnalysis(rows)
  ```

  The transitions are a pure reducer (Vitest); the hook runs the reads and is keyed by the account, so signing out or in as someone else starts over. It flows down as props, as the rest of the app's state does.
- **Reads.** On sign-in: the three reads in parallel, once. After that the store changes only through its actions; pages never read.
- **A sync's answer is applied, not followed by reads.** `applySync` replaces the connections with the answer's. If the answer says games were added or changed, the store reads the games again (only the games; ticket 07 removes this read too). The sync answer gains `changed` (stored games rewritten by this sync), next to `added`; `VisitSync.version` goes.
- **The visit sync decides from the store's connections** (no read of its own); a tab's return posts the sync directly when what the tab knows says a site is stale, and the server's throttle answers if another tab got there first (the answer carries the connections).
- **Games before analysis.** My Games is `loading` only while connections or games are; the analysis rows fill in when they land, and until then nothing shows an analysed count.
- **Paging without the empty request.** `fetchAllPages` asks the first page for the exact total (PostgREST's count in `Content-Range`) and stops when it has that many rows; without a total it reads until an empty page, as today. The server's stored-id read uses the same helper and saves a round trip per site.
- **Ticking.** A small hook gives the status lines the time every 30 seconds while the tab is visible; `syncedText`'s wording is unchanged.

### 3. The analysis queue keeps going (ticket 03)

- The queue takes its games and analysis rows from the store and starts when both are loaded; it no longer waits for the visit sync to settle, and the `onGamesAdded` listener and the restart-on-added effect go.
- **How it learns of new games:** the runner is given the store's current games (a getter over a ref Root keeps current) and a subscription. On a change, a pure function compares the games it knew with the games now and yields ids to add (new games, and games whose moves changed) and ids to drop (gone). Added ids go into the work queue newest first, ahead of older waiting games; dropped ids leave it. Workers in the middle of a game finish it. A queue that had reached "done" waits for the next change instead of ending.
- A game removed while a worker is on it is not written. A game whose book depth changed is picked up by the existing recompute pass on the next loop.
- Each row the queue writes goes to the store (`putAnalysisRow`); the queue's own `rows` field goes. My Games' fold (a few rows at a time, so charts don't jitter) lags the store's rows. When the queue re-reads rows after waiting on another tab's lock, it hands them to the store (`setAnalysis`).
- The engine, the lock, the pause rules, the pace and the failure surfacing from `fix/silent-errors` are unchanged.

### 4. Chess.com ETags (ticket 04)

- **Cursor fields (additive):** `ChesscomCursor.etags?: Record<string, string>`, the ETag of each month read to its end, keyed `'YYYY/MM'`, kept only for the months a later sync can read (from `lastMonth` on; at most three), stored and sent verbatim (weak validators included).
- **Request:** a month with a stored ETag is asked for with `If-None-Match`. 304: the month is skipped, nothing parsed. 200: the stored-id check, then the new games; its `ETag` header replaces the stored one.
- **Missing or stale:** no stored ETag, or a 200 without an `ETag` header, means a plain read next time too. A changed month simply answers 200.
- **An ETag is remembered only when nothing can be lost:** the month was read to its end (not cut by the per-sync game cap) and the games were saved; it is written with the cursor in the same connection write. A failed sync keeps the old ETags.
- **Never conditional:** a first sync, the re-read (overwrite), and any month without an entry.
- The archives list is fetched plainly (small; it tells us which months exist). Requests to Chess.com stay serial.
- Lichess needs nothing: its `since` cursor already asks only for what is new.

### 5. Fresher, with an invisible throttle (ticket 05)

- A site is stale after **2 minutes** (visit and tab return); the throttle is **10 seconds**. One constant each, shared by the server, the Profile view and the e2e fake.
- **The throttle is per connection:** a call works every connection that didn't sync within 10 seconds; `skipped` is true only when it worked none. A site just connected syncs at once, whatever the other did. (The owner asked for 10 seconds per account; this keeps that bound per site and removes the wait-out. Flagged in the report.)
- **Failures:** as `fix/silent-errors` leaves it, a failed sync doesn't move `last_synced_at`. The server stamps `connections.last_attempt_at` (migration 0005; owner's decision of 2026-11-19, in place of an `attemptedAt` in the cursor) at the start of every attempt; a connection whose last attempt failed is held back for **3 seconds** from it, so Retry works almost at once but a loop can't hammer a site. Each further failure in a row doubles the hold, up to 2 minutes (the cursor counts them in `failures`), and the browser's staleness counts a failed attempt as the site's last try.
- **Text:** a throttled answer is treated as fresh and says nothing. "Another site synced under a minute ago; this one starts in N s", "A sync ran less than a minute ago; Retry in a minute" and "Synced less than a minute ago." go. Refresh keeps "No new games." and "N new games."; failures keep their message and Retry.

### 6. A version bump re-matches stored games (ticket 06)

- When a connection's cursor is behind `SUMMARY_VERSION`, the server reads that connection's stored games (id and summary, paged), rebuilds each game from its summary (side, moves, result, time, ratings) and runs the matcher. Rows whose summary changed are upserted in one write; the cursor takes the new version. Then the normal incremental sync runs in the same call. No site is asked for anything beyond that.
- **Which trees:** the opening is detected again from the moves (trunks only, no tree needed), not taken from the stored `openingId`, and each detected opening's tree is loaded once through the same lazy `loadTree`.
- **A stored game that now matches no opening is kept as it is** (today's re-import never deletes either).
- **Fallback:** if any of the connection's stored games inside the first-sync window (a year) has no moves, the connection takes the old path once: the window re-read, overwriting.
- **A wider net needs the sites:** games that matched nothing were never stored, so a bump can't find them. A second constant, `WINDOW_VERSION` (cursor field `windowVersion`, absent = current), triggers the window re-read; it is bumped only when the set of matchable games grows (an opening is added). Not bumped by this work.
- The answer's `changed` counts the rewritten games, so the store reads the games again (until ticket 07 carries them).

### 7. The answer carries the games (ticket 07)

- `SyncResult` gains `games?: { id: string; platform: 'lichess' | 'chesscom'; summary: GameSummary }[]`: the rows this call added or rewrote. When there are more than 200 the field is left out and `reload: true` is set instead (Vercel caps a response at 4.5 MB).
- `applySync` merges `games` into the store by id; with `reload` it reads the games again; with neither, nothing. No GET follows a normal sync.
- Refresh's notice counts `added` as before.

### 8. A first sync in small calls (ticket 08)

- **Protocol.** The request is unchanged (`POST /api/sync`, no body). The server keeps the place in the connection's cursor, so any tab, device or old client can carry on. Each call does one unit of work per connection: a pending backfill chunk if the cursor has one, else the incremental sync. The answer adds:
  - `more: boolean`: some connection still has a backfill pending; the client calls again at once.
  - on each connection, `next?: string`: the month (`'YYYY/MM'`) its next chunk will read.
- **Chess.com chunk = one month.** First call: the archives list, the newest month in the window; the cursor gets `lastMonth` and `backfill: { before, floor, left, overwrite? }` (`before`: the month just read; `floor`: a year back; `left`: games still allowed of the 500). Each later call: the list, the newest month older than `before` and not below `floor`; `before` moves. The backfill ends when no such month exists or `left` reaches 0.
- **Lichess chunk = 100 games.** First call: `since` a year back, `max` 100, newest first; the `since` cursor moves to the newest game as today, and if 100 came back, `backfill: { until, floor, left }` (`until`: just before the oldest game fetched). Each later call asks for up to 100 games between `floor` and `until`. It ends on a short page or `left` 0.
- **`last_synced_at` is written when the backfill ends**, not before: until then the site reads as never synced, so every visit is due and carries on, and the throttle (ticket 05) never holds a chunk back. Chunk calls are bounded by the work left (at most 13 months and 5 Lichess pages per connection), so they need no throttle of their own.
- **Idempotent.** Games are inserted with duplicates ignored; a chunk run twice (two tabs, a retry) adds nothing the second time. Two tabs racing can at worst repeat a chunk.
- **A failure mid-way** sets the connection's error and leaves the cursor where it was: the stored games stay, the next sync starts at the same chunk. The other connection carries on.
- **The re-read fallback (ticket 06)** runs through the same chunks with `overwrite`.
- **Client.** `syncNow` becomes a loop: post, apply the answer to the store, repeat while `more` (at most 40 calls; it stops on an error or a sign-out). It reports the month in flight; the Refresh button and the Profile tile read "Syncing · Oct 2026" (short month and year from `next`), and "Syncing…" for the first call and for ordinary syncs. `added` is summed over the loop for Refresh's notice.

## Testing Decisions

Good tests here assert what leaves the system: the requests made to the sites, the round trips to the database, the rows stored, the answer returned, and what the page shows. None assert private functions or call order beyond counts.

**Seams (all exist today):**

1. **Vitest on the sync handler with `api/_lib/fake.ts`** (`api/sync.test.ts`): the fake fetch records every URL and its request headers; the fake database gains a log of round trips (table and operation, one entry per awaited query) and support for an exact count. Catches: what is fetched, parsed-or-not (a 304 path stores nothing), cursor and ETag movement, chunk boundaries, idempotency, throttle rules, the answer's fields. Misses: real site behaviour (rate limits, CDN caching), real Postgres.
2. **Vitest on pure modules**, colocated: the matcher walk and tokenizer (`src/games`), the plans and cursors (`src/games/sync`), the paging helper, the store's reducer and the queue's delta function (`src/account`, `src/analysis`). Catches: rules and edge cases. Misses: wiring.
3. **Playwright with `e2e/fakes/account.ts`**: `fake.requests` already lists every request; the fake's `/api/sync` gains the new answer fields, per-connection throttling, scripted chunks and a per-call hold; its REST fake answers the exact count. Catches: how many requests a visit makes, games before analysis rows, a new game appearing with no re-read, the queue not restarting, tab-return timing (page clock), the progress line. Misses: the real function.
4. **The bench script** (`npx tsx`, no test runner): CPU before and after on the fixture. Reported in the ticket, not asserted in CI (machine-dependent), except the "identical summaries" check, which is a Vitest test on a small committed sample.

**Measurements each ticket reports** (in its `## Comments`, before on master's code, after on the ticket's):

| Ticket | Before → after |
| --- | --- |
| 01 | `bench-sync` ms: parse, detect, match, total. Database round trips of a nothing-new sync (the baseline number, now asserted). |
| 02 | Requests of a visit to `#/games`: fresh site; stale site with nothing new. Requests on moving Games → Profile → Games. |
| 03 | `game_analysis` and `games` reads after a sync that adds a game (was a full re-read each; now 0 until 07 removes the games read). Whether an analysis row is written while the sync is held (no → yes). |
| 04 | Site requests and PGNs parsed on a nothing-new Chess.com sync (whole month → list + 304, 0 parsed); `bench-sync --month` ms for the 200 path with every game stored (parse skipped). |
| 05 | The constants; the texts removed; site requests when Retry is pressed 1 s and 4 s after a failure (0, then 1). |
| 06 | Site requests on a bump sync (14 for Chess.com → 2); `bench-sync --rematch` ms for 500 stored games. |
| 07 | REST reads after a sync that adds a game (1 → 0). |
| 08 | Site requests in the longest single call of a 13-month first sync (14 → 2); calls made; Playwright: first games visible after call 1. |

**Prior art:** `api/sync.test.ts` (fake fetch with a `urls` array, first sync, re-import, throttle, row cap); `src/account/paging.test.ts`; `src/games/sync.test.ts`; `e2e/games.spec.ts` (the `syncs(fake)` counter, `syncHold`, "sync on visit" tests); `e2e/fakes/analysis.ts` and `engine.ts` for the queue.

## Dependencies

- `fix/silent-errors` merged to master (touches the sync's failure path and the analysis queue). Tickets 03 and 05 re-read both files before changing them.
- Chess.com's published-data API: `ETag` and `If-None-Match` on every endpoint, serial requests unlimited, parallel ones may get 429 (https://www.chess.com/news/view/published-data-api).
- Lichess's games export: `since`, `until`, `max`, newest first.
- No schema migration: every new field is inside `connections.cursor` (jsonb) or the sync's JSON answer.
- No new npm dependency.

## Risks

- **A wrong ETag rule loses games for good** (a month marked seen that wasn't fully saved). Contained by storing an ETag only after the month was read to its end and saved, in the same write as the cursor; tested with a failing save and with the game cap.
- **The tokenizer disagrees with chess.js on some PGN.** Contained by a test that compares its moves with `pgnToUci`'s on every fixture game and on PGNs with clock comments, promotions, castling, checks and a truncated game; a PGN the tokenizer can't read yields no moves, as today.
- **A re-match bug rewrites every stored game wrongly.** Rows are only rewritten, never deleted, and a later version bump re-matches again from the same moves, so it is recoverable without the sites. The identical-summaries test guards the matcher.
- **Chunk state in the cursor races between tabs.** Last write wins and can repeat a chunk; inserts ignore duplicates, so the result is the same games. Tested by replaying a chunk.
- **A first sync abandoned mid-way** leaves the site reading "not synced yet" with some games stored; any later visit carries on. Accepted.
- **The store is one more copy to keep right** (the queue's rows, the sync's games, a disconnect). The reducer is pure and tested; a disconnect reads everything again.
- **Seven times more visits sync** at 2 minutes. Each is two small requests after ticket 04, which is why 05 is blocked by it.
- **Chess.com's CDN** may serve a cached month for a while after a game ends (its documentation mentions refreshes "at most once every 12 hours"; the current month has been observed fresher). Nothing here can beat that; a game can still lag.
- **Old clients after ticket 08** make one call per visit and so finish a first sync over several visits. Accepted (a reload fixes it).
- **Secrets and authorization:** unchanged. The function still authenticates the bearer token and writes with the service role; the browser still reads through row-level security; no new key, no new table.

## Verification

- `npm run lint && npm test && npm run build && npm run e2e` after every ticket.
- `npm run bench-sync` before and after tickets 01, 04 and 06, numbers in the ticket.
- By hand, on the deployed app after 08 (the owner): connect Chess.com on a fresh account and watch games arrive month by month with "Syncing · {month}"; play a game, return to the tab after two minutes and see it; press Refresh twice quickly; reload and check the network panel shows one read each of connections, games and analyses.

## Out of Scope

Deferred by the owner on 2026-11-19:

- Storing games that match no opening (a schema change).
- Keeping a Lichess token for the faster authenticated export (privacy).
- The browser fetching from the sites directly.
- Supabase Realtime.
- Parallel month fetches (Chess.com warns of 429s).

Also not here: sending a contact `User-Agent` to Chess.com; re-matching bot games; any change to what a game summary contains; any new copy beyond the one progress line.

## Further Notes

- Line numbers in the brief were checked against master at `748baf4`: the index rebuild is `matchGame`'s first lines, the parse-before-id check is in `fetchChesscomGames`' inner loop, the empty extra page is `fetchAllPages`' loop, the version bump is in `useVisitSync`'s `done` update, and the failed sync's `last_synced_at` write is in `syncConnection`'s catch (which `fix/silent-errors` changes).
- "Sync", "first sync" and "re-match" are now in `CONTEXT.md`.

## Tickets

- 01 Faster matching and parsing, and the function's time limit (blocked by: none)
- 02 One account store: a calm page (blocked by: 01)
- 03 The analysis queue keeps going (blocked by: 02)
- 04 Chess.com ETags: only fetch what changed (blocked by: 01)
- 05 Fresher: stale after 2 minutes, a 10-second throttle nobody sees (blocked by: 02, 04)
- 06 A version bump re-matches stored games (blocked by: 01, 02)
- 07 The sync's answer carries the games (blocked by: 02)
- 08 A first sync in small calls, with progress (blocked by: 04, 05, 07)
