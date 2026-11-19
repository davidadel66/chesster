# 06: A version bump re-matches stored games

Status: ready-for-agent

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
