# A sync is small, conditional steps the server can resume

Status: accepted (David, 2026-11-19); amends ADR 0004 (the 15-minute staleness, the once-a-minute throttle, the tab return's re-read, "read again when it finishes"). Spec: `.scratch/fast-sync/spec.md`.

A sync used to be one blocking call that re-read what it already had: the whole current Chess.com month every time, a year of months on a first sync or after a summary-version bump (an estimated 15–25 seconds with no progress), followed by the browser reading every game and analysis row again. To hide that cost, a site only counted as stale after 15 minutes and the server refused a second sync within a minute, so a game just played was missing on tab return and the throttle leaked into the UI as countdowns.

Decided by David: make the sync cheap, then make it frequent.

- **Conditional.** The connection's cursor remembers each Chess.com month's ETag; a month is asked for with `If-None-Match`, so a nothing-new sync is the archives list and one 304. An ETag is remembered only once its month was read to the end and saved.
- **Frequent.** A site is stale after 2 minutes (was 15), on a visit and on a tab's return. The throttle is 10 seconds (was 60) and per connection: a call works every site not synced within it. A failed attempt holds its site back 3 seconds, not the full window, and twice as long for each further failure in a row, up to 2 minutes; the server stamps every attempt's start in `connections.last_attempt_at` (migration 0005, accepted by David on 2026-11-19), and a visit counts a failed attempt as the site's last try, so a site that keeps failing is tried every 2 minutes, not on every load. A tab's return posts the sync without reading the connections first; the throttle answers if another tab got there first.
- **Resumable.** A first sync runs as repeated short calls, newest games first: one Chess.com month, or 100 Lichess games, per call. The place is kept in the cursor (`backfill`), not by the client, so a closed tab, a second tab or another device carries on. `last_synced_at` is written when the backfill ends; until then the site reads as never synced and every visit is due.
- **Applied, not re-read.** The answer carries the connections and the new and changed game rows; the browser's one store of the account's data (Root) merges them. A sync that changed nothing causes no read.
- **A summary-version bump re-matches the stored games from their stored moves** on the server, with no site calls. Asking the sites again is kept for games stored without moves and, under its own version (`WINDOW_VERSION`), for when the set of matchable games grows: games that matched no opening were never stored, so only the sites have them.

## Considered Options

- **Keep one long call and stream progress**: still one request near the function's time limit, and nothing survives a closed tab.
- **A continuation token held by the client**: lost with the tab; an old cached client or a second device could not continue.
- **Parallel month fetches**: Chess.com's published-data API asks for serial requests and answers parallel ones with 429.
- **The browser fetching from the sites itself**, **Supabase Realtime**, **a kept Lichess token for the faster export**, **storing games that match no opening**: deferred by David on 2026-11-19 (privacy, a schema change, or more moving parts than the gain justifies now).
- **Mark the site synced on the first chunk**: other tabs and the throttle would treat a half-read site as fresh, and nobody would finish it.

## Consequences

- The cursor is now working state (ETags, `backfill`, `failures`, `windowVersion`), all additive jsonb. One migration: `connections.last_attempt_at` (0005, nullable); until it is applied the sync works without the failure hold. Two tabs can repeat a chunk; inserts ignore duplicates, so the games end the same.
- A first sync abandoned mid-way shows "not synced yet" beside the games already stored until a later visit finishes it.
- Visits sync about seven times as often; each costs two small site requests when nothing is new.
- Chess.com's CDN can still serve a month a little stale; the app cannot be fresher than the site's API.
