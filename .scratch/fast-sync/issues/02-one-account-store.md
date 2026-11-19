# 02: One account store: a calm page

Status: ready-for-agent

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

- [ ] Playwright (`fake.requests`): opening `#/games` signed in with a fresh site makes exactly one GET each of `/rest/v1/connections`, `/rest/v1/games` and `/rest/v1/game_analysis` from the pages and Root (the queue's own reads, until ticket 03, are counted separately and noted), and no `POST /api/sync`.
- [ ] Playwright: with a stale site and nothing new, one `POST /api/sync` and no GET of connections, games or analyses after it; the status line reads "synced just now" from the answer.
- [ ] Playwright: Games → Profile → Games makes no further GET of the three.
- [ ] Playwright: with the `game_analysis` read held, the games list is visible and no analysed count is shown; releasing it fills the analysis in.
- [ ] Playwright (page clock): a status line reading "synced just now" reads "synced 2 min ago" two minutes later with no request made.
- [ ] Playwright: a sync that adds a game shows it (one GET of games, none of connections or analyses); a failed games read keeps the Retry state as today.
- [ ] Unit: the reducer (each load independent; `applySync` with and without changes; a failed reload after a good one keeps the rows; account change resets).
- [ ] Unit: `fetchAllPages` with a total (no extra request, including a total above the server's row cap, read in several pages) and without one (today's behaviour).
- [ ] `api/sync.test.ts`: `changed` counts rewritten games on the re-import; the stored-id read makes one round trip fewer per site than ticket 01's baseline.
- [ ] Before/after request counts for the three visits above (fresh, stale with nothing new, moving between pages) in this ticket's `## Comments`.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/account/accountData.ts` (new, + test), `src/account/accountGames.ts` (removed), `src/account/visitSync.ts`, `src/account/connections.ts`, `src/account/paging.ts` (+ test), `src/account/games.ts`, `src/account/analysis.ts`, `src/account/synced.ts`, `src/Root.tsx`, `src/components/GamesPage.tsx`, `src/components/GamesAnalysis.tsx`, `src/components/ProfilePage.tsx`, `api/_lib/sync.ts`, `api/_lib/fake.ts`, `api/sync.test.ts`, `e2e/fakes/account.ts`, `e2e/games.spec.ts`, `e2e/profile.spec.ts`.

## Tests

Vitest for the reducer and paging; Playwright for request counts, games before analysis and ticking. Reset local state with keys, not effects (CLAUDE.md).
