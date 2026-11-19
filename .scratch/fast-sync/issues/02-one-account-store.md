# 02: One account store: a calm page

Status: ready-for-human (built on `fs/02-store`; left for a human: the merge into `feat/fast-sync`, beside ticket 04's edits of `api/_lib/sync.ts`, `api/_lib/fake.ts` and `api/sync.test.ts`. See Comments for the request counts and the deviations)

Blocked by: 01 (the fake database's round-trip log)

Size: M–L

## Spec

`.scratch/fast-sync/spec.md` ("2. One account store"); decisions.md; ADR 0010.

## What to build

Signed in, the account's connections, games and analysis rows are read once and every page shows that one copy.

- Root owns `useAccountData(session)`: three independent loads (connections, games, analysis rows) over a pure reducer, with `reload`, `applySync`, `putAnalysisRow`, `setAnalysis`. It replaces `useAccountGames`, My Games' own reads and both pages' `useConnections`; it is passed down as props and starts over when the account changes.
- A sync's answer is applied: the connections are replaced from it; the games are read again only when `added + changed > 0` (the server's answer gains `changed`: stored games rewritten). `VisitSync.version` goes.
- The visit sync decides from the store's connections; a tab's return posts the sync directly when what the tab knows says a site is stale.
- My Games shows the games as soon as connections and games are loaded; the analysis rows fill in when they land, and no analysed count shows before they do. The existing states (off, signed out, loading, error with Retry, no site, empty, populated) and their texts are unchanged.
- `fetchAllPages` stops at the exact total the first page reports (no empty request); with no total it reads to an empty page as today. The browser's two reads and the server's stored-id read use it; both fakes answer the count.
- "synced N min ago" ticks every 30 seconds while the tab is visible, on My Games and the Profile tiles.
- The analysis queue is not changed here beyond what compiles: it keeps its own reads and its gate until ticket 03.
- Profile's connect, Sync now and disconnect go through the store (`applySync`; a disconnect reloads all three).

## Acceptance criteria

- [x] Playwright (`fake.requests`): opening `#/games` signed in with a fresh site makes exactly one GET each of `/rest/v1/connections`, `/rest/v1/games` and `/rest/v1/game_analysis` from the pages and Root (the queue's own reads, until ticket 03, are counted separately and noted), and no `POST /api/sync`.
- [x] Playwright: with a stale site and nothing new, one `POST /api/sync` and no GET of connections, games or analyses after it; the status line reads "synced just now" from the answer.
- [x] Playwright: Games → Profile → Games makes no further GET of the three.
- [x] Playwright: with the `game_analysis` read held, the games list is visible and no analysed count is shown; releasing it fills the analysis in.
- [x] Playwright (page clock): a status line reading "synced just now" reads "synced 2 min ago" two minutes later with no request made.
- [x] Playwright: a sync that adds a game shows it (one GET of games, none of connections or analyses); a failed games read keeps the Retry state as today.
- [x] Unit: the reducer (each load independent; `applySync` with and without changes; a failed reload after a good one keeps the rows; account change resets).
- [x] Unit: `fetchAllPages` with a total (no extra request, including a total above the server's row cap, read in several pages) and without one (today's behaviour).
- [x] `api/sync.test.ts`: `changed` counts rewritten games on the re-import; the stored-id read makes one round trip fewer per site than ticket 01's baseline.
- [x] Before/after request counts for the three visits above (fresh, stale with nothing new, moving between pages) in this ticket's `## Comments`.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/account/accountData.ts` (new, + test), `src/account/accountGames.ts` (removed), `src/account/visitSync.ts`, `src/account/connections.ts`, `src/account/paging.ts` (+ test), `src/account/games.ts`, `src/account/analysis.ts`, `src/account/synced.ts`, `src/Root.tsx`, `src/components/GamesPage.tsx`, `src/components/GamesAnalysis.tsx`, `src/components/ProfilePage.tsx`, `api/_lib/sync.ts`, `api/_lib/fake.ts`, `api/sync.test.ts`, `e2e/fakes/account.ts`, `e2e/games.spec.ts`, `e2e/profile.spec.ts`.

## Tests

Vitest for the reducer and paging; Playwright for request counts, games before analysis and ticking. Reset local state with keys, not effects (CLAUDE.md).

## Comments

### Built (agent, 2026-11-19, branch `fs/02-store`)

**What changed.** Root owns `useAccountData(session)` (`src/account/accountData.ts`): the pure `accountReducer` over three independent loads (`connections`, `games`, `analysis`, each `loading | error | done`), tagged with the account so a read that lands for another account changes nothing, and the actions `reload(part?)`, `applySync(answer)`, `putAnalysisRow(row)`, `setAnalysis(rows)`. Signed in, the three are read in parallel, once; signed out or with accounts off the store is empty and loaded. It replaces `useAccountGames` (file removed), My Games' own two reads and both pages' `useConnections`, and goes to My Games and Profile as the `account` prop. `applySync` replaces the connections with the answer's and reads the games again only when `syncChangedGames(answer)`: `added + changed > 0`, or the answer was throttled (see the reviews). The server's answer gains `changed` (stored games rewritten by the re-import); an answer without it, from a server not yet deployed, reads the games as the app always did. `VisitSync.version` is gone: the visit sync takes the store, decides from its connections once they are read, and applies its answer; a tab's return posts the sync with no read, when both what the tab learned at its check and the store's connections say a site is stale (so a Refresh or a Profile sync since, or nothing connected, posts nothing). `fetchAllPages` takes the first page's exact total (`select(…, { count: 'exact' })`, asked on the first page only) and stops when it has that many rows; the browser's two reads and the server's stored-id read use it, and both fakes answer the count. `useNow` (`src/account/now.ts`) moves the status lines' time on every 30 seconds while the tab is visible, on My Games' status list and each Profile tile.

**What you see.** My Games is "Loading your games…" only while the connections or the games load. With the analysis rows still on their way it shows the status row, the filters, the placeholders and the games themselves (date, site, speed, opening, result; accuracy, stages and turning point blank; such a row doesn't open), with no "Analysing N of M" and no numbers; the rows fill in when they land. The list is every game of the selection from then on too: a game the engine hasn't reached keeps its blank cells until its row lands, so nothing leaves the list. A sync that found nothing changes only the "synced just now" line. Moving between My Games and Profile shows what is in the store at once.

**Requests** (Playwright against the dev server, `fake.requests`; GETs of `connections` / `games` / `game_analysis`, and `POST /api/sync`). "Before" is `feat/fast-sync` at 3aaf632, measured with the same throwaway spec; the dev server's StrictMode runs each page's mount effects twice, which is part of the before numbers (a production build makes fewer). The queue's own reads (one of the games and one of the rows per start, until ticket 03) are inside both columns: the after column is 1 from the store plus the queue's.

| Visit | | connections | games | game_analysis | POST /api/sync |
| --- | --- | ---: | ---: | ---: | ---: |
| `#/games`, fresh site | before | 3 | 8 | 6 | 0 |
| | after | 1 | 2 | 2 | 0 |
| `#/games`, stale site, nothing new | before | 4 | 12 | 8 | 1 |
| | after | 1 | 2 | 2 | 1 |
| `#/games`, stale site, one new game | before | 4 | 15 | 8 | 1 |
| | after | 1 | 3 | 2 | 1 |
| then Games → Profile → Games | before | 4 | 4 | 4 | 0 |
| | after | 0 | 0 | 0 | 0 |

The after numbers are asserted in `e2e/games.spec.ts` ("one store: …", with `QUEUE_READS = 1` naming the queue's share; ticket 03 sets it to 0). Server: a nothing-new sync of two sites makes 5 database round trips (ticket 01's baseline: 7), asserted in `api/sync.test.ts`.

**Deviations (small; say if any should go the other way).**
- `AccountData` has a fourth field, `gamesReloadError`: a reload of the games that fails after a good read keeps the rows (as the ticket asks) and My Games still says "Your games didn’t reload: …" (as today). While it is set, the next sync's answer reads the games again even if it changed nothing.
- **The games list now holds every game of the selection, analysed or not** (`listedGames`, `waitingRow`), in every shape of the page; before, it held the analysed games only. It is what lets the games show before the rows without leaving again when they land (the first build listed them only while the rows loaded, and the spec review caught the list shrinking). The headline's "Games" still counts analysed games. A product call the owner may want the other way: the alternative is no list until the rows land.
- A throttled answer (`skipped`) reads the games: another tab or device synced within the throttle and its games aren't in this answer. So does a sync that failed (it may have stored games first).
- A failed read of the games now fails for the whole app's one copy: the e2e "the analysis queue’s own read failing" presses My Games' Retry before the queue's (the page's own second read used to hide it).
- "A reload that fails after a Refresh" needs a sync that changes the games (one that adds nothing no longer reads); the test's sync now adds a game.
- The store reads once per account even when React runs the effect twice (a `startedFor` ref), so the dev server counts as production does.
- Profile keeps "Another site synced under a minute ago; this one starts in N s" and My Games "Synced less than a minute ago." until ticket 05.

**For the next tickets.** 03: the queue takes `account.games` / `account.analysis` (start when both are `done`), calls `putAnalysisRow` and `setAnalysis`, drops `AnalysisQueue.rows`, `onGamesAdded` and the `settled` gate; My Games' `newerRows(readRows, …)` and `useFoldedRows` then fold over the store's rows; set `QUEUE_READS` to 0 in `e2e/games.spec.ts`. 06: `changed` is already in `SyncResult` and counted by `applySync`. 07: `SyncAnswer` (`src/account/connections.ts`) gains `games` / `reload`; `applySync` merges with a new reducer action instead of `read('games')`; `syncChangedGames` is the one place that decides.

### Reviews (agent, 2026-11-19)

Three read-only reviews of ff1c8f0: standards, spec, correctness.

Fixed:
- **The games list shrank, or vanished for an account with nothing analysed, when the rows landed** (spec). The list is every game of the selection in all shapes of the page; e2e covers the rows held and nothing analysed.
- **A tab's return ignored a Refresh or a Profile sync since the visit's check** and posted a real sync (spec). The return now also needs the store's connections to say a site is stale; e2e "a tab shown again long after its visit, but soon after a Refresh, syncs nothing".
- **Games stored by a sync this tab got no answer for stayed unseen** (correctness): a failed sync (the visit's, Refresh's, a Profile tile's) and a throttled answer now read the games.
- **A failed first read of the connections switched the visit sync off for the page load** (correctness): a tab's return reads them again, and the check runs when they land.
- **A sync answered after its account signed out could drop the next account's reads** (correctness): `applySync` and the reads do nothing for an account that is no longer the one started.
- `CLAUDE.md`'s Accounts paragraph still said the pages reload on the visit sync's `version` (standards, spec).
- `valueOr(load, fallback)` replaces the repeated `status === 'done' ? value : …`; the waiting and analysed shapes of `GamesAnalysis` are one component again (standards).

Rejected, with the reason:
- *The `start` dispatch in the hook's effect resets state in an effect*: a hook can't be keyed; the reducer tags the data with its account and `accountDataOf` never shows another account's, and the effect is what starts the reads.
- *`gamesReloadError` is a fourth field and reads the games on a sync that changed nothing*: it keeps today's "Your games didn’t reload" and brings the page level again on the next sync; without it a failed reload after a good read would be silent.
- *`Page<T>` still allows a bare array; a missing `changed` reads the games*: the first is the ticket's "with no total it reads to an empty page as today"; the second keeps a tab safe against a server deployed before this ticket.
- *`syncNow` then `applySync` at three call sites; `SyncAnswer` mirrors the server's `SyncResult`*: ticket 08 turns `syncNow` into a loop that applies each answer, which is where the three become one; the browser doesn't import from `api/`.
- *The same counted `select` in three readers*: three different tables, columns and error types around one helper call.
- *Count-bounded paging can stop one row short if a row sorting before the offset is inserted mid-read* (more than 1000 rows and a concurrent insert): known; the next read is whole, and reading on to an empty page is the request this ticket removes.
- *Names (`behind`, `latest`, `IDLE`, `load`)*: local, each beside the comment that says what it holds. The `as AccountAction` cast on the `loaded` dispatch stays: TypeScript can't correlate a part with its value across the mapped union.

Known: games another device stored more than a throttle ago don't show until a sync of this tab adds or changes something, or the page reloads (the old app re-read after every sync; ticket 07's answer carries only the call's own rows too). `applySync` is the one the sync started with, so `gamesReloadError` can be one render stale there: at worst one read more or less.

