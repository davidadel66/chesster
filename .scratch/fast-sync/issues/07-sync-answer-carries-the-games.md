# 07: The sync's answer carries the games

Status: ready-for-human (built on `fs/07-answer`; left for a human: the merge into `feat/fast-sync`. See Comments for the numbers, the deviations and one known race)

Blocked by: 02

Size: S–M

## Spec

`.scratch/fast-sync/spec.md` ("7. The answer carries the games"); decisions.md; ADR 0010.

## What to build

A new game appears on the page when the sync finishes, with nothing read again.

- The sync's answer gains `games`: the rows this call added or rewrote (`id`, `platform`, `summary`). Above 200 rows the field is left out and `reload: true` is set.
- The store's `applySync` merges `games` by id (through the same reader the games read uses, so old stored shapes fold the same way); with `reload` it reads the games; with neither it reads nothing.
- Refresh's notice still counts `added`.
- An answer without the new fields (an old server during a deploy) falls back to ticket 02's rule: read when `added + changed > 0`.

## Acceptance criteria

- [ ] `api/sync.test.ts`: the answer's `games` are exactly the rows written by the call (new ones and, on a re-match or re-read, rewritten ones); 201 rows give `reload: true` and no `games`; a nothing-new sync gives an empty list.
- [ ] Unit: `applySync` merges, replaces a rewritten game, leaves the others' object identity alone, and asks for a read on `reload`.
- [ ] Playwright: a sync that adds a game shows it on My Games with no GET of `/rest/v1/games` after the first; the Profile's figures and the game count follow.
- [ ] Playwright: the analysis queue picks the merged game up (with ticket 03 built; otherwise note it).
- [ ] Before/after in `## Comments`: REST reads after a sync that adds a game (1 → 0), and the answer's size for 1 and for 200 games.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`api/_lib/sync.ts`, `api/sync.test.ts`, `src/account/accountData.ts` (+ test), `src/account/connections.ts`, `src/account/games.ts`, `e2e/fakes/account.ts`, `e2e/games.spec.ts`.

## Tests

Vitest for the handler and the reducer; Playwright for the request count.

## Comments

### Built (agent, 2026-11-19)

**The answer.** `SyncResult` (`api/_lib/sync.ts`) gains `games`: the rows the call wrote, new and rewritten (a re-match, a re-read), as `{ id, platform, summary }`, each id once as it ends up. More than `ANSWER_GAMES_MAX` (200) rows: `games` is left out and `reload: true` set. A sync that wrote nothing answers `games: []`. Rows whose write failed are not carried; a re-match that was saved is carried even if the site then fails.

**The store.** `applySync` (`src/account/accountData.ts`) asks the pure `gamesAfterSync(answer, { ready, behind })`: `merge` (the reducer's `mergeGames`, through `gamesOfRows`, the reader `loadAccountGames` uses; the other games keep their objects, and the analysis rows stand unless a game's moves changed), `read`, or `none`. Refresh's notice still counts `added`. Nothing new is shown or said when a game arrives: it is in the list and the counts when the sync ends, and the analysis queue takes it from the store.

**Before / after, a sync that adds a game** (asserted in `e2e/games.spec.ts`, "the answer carries the games"):

| | before (ticket 02) | after |
| --- | ---: | ---: |
| GET `/rest/v1/games` after the sync | 1 | 0 |
| GET `/rest/v1/connections`, `/rest/v1/game_analysis` after the sync | 0 | 0 |

The same for a sync that rewrote a game (`changed: 1`): 1 → 0.

**The answer's size** (`SIZES=1 npx vitest run api/sync.test.ts -t "for 1 and for 200" --reporter=verbose`; the test's 8-ply Italian game): nothing new 272 bytes; 1 game 1,034 bytes; 200 games 152,873 bytes (about 760 bytes a row). A real game's row is larger with its moves (about 5 bytes a ply) and its `needed` list; at 5 KB a row, 200 rows are 1 MB, under Vercel's 4.5 MB.

**Deviations and choices.**
- **A throttled answer carries neither `games` nor `reload`.** The server worked nothing and can't say what another tab's sync stored, so the client falls back to ticket 02's rule, which reads the games on `skipped`. Unchanged behaviour.
- **An answer with rows is read, not merged, while the games aren't read yet or a read of them is on its way** (the read may be from before the sync wrote, and would overwrite the merged rows when it lands); and when the last reload failed, as before. The second read replaces the first. Where the reads stand is held in refs, so the answer of a sync posted before the games landed still merges (both orders are Playwright cases).
- `syncChangedGames` became `gamesAfterSync` (the old rule is its no-rows branch); `syncConnection`'s callback now also hands over the rows written.
- The e2e fake's sync answers as the server does: `syncCarries` (`'games'`, `'reload'`, `'nothing'` for a server from before this ticket) and `pendingRewrites`.

**Known race, not fixed here.** A site disconnected while a sync is in flight: the answer's rows for that site are merged back into the store (before, the read that followed showed what the database held). The same race already existed around it: the answer's connections put the site back in the store, and the server's own state write re-creates the connection. Guarding the merge alone would hide one symptom; the fix belongs with the disconnect (hold it while a sync runs, or have the sync skip a connection that is gone). Say if wanted.

### Review (agent, 2026-11-19)

One independent read-only review (correctness, spec, standards). No correctness must-fix.

- Fixed: the two Playwright cases for an answer landing around a games read (the refs had no cover).
- Not changed: the disconnect race (above); two concurrent syncs can both carry the same new row though one wrote nothing (identical content, the merge is idempotent); another tab's games arrive only on that tab's own throttled answer or next load, as under ticket 02; `SyncedGame` is declared on both sides (the API never imports `src/account/connections.ts`); the size measurement stays as an opt-in test.

**Checks.** `npm run lint`, `npm run build`, `npm test` (2548 passed, 2 skipped) green. Full e2e on :5299 (before the two race cases were added): 205 passed, 3 failed with the machine under another suite's load (app.spec.ts:4411 reply chips, header.spec.ts:60, gallery.spec.ts:678), none in code this ticket touches. Run again alone: the first two passed; gallery.spec.ts:678 (Back to the Black gallery, a known timing-sensitive test) passed 1 run of 3 at a load average of 35, so it is not shown green here. The eight cases of this ticket (the six "answer carries the games", the re-matched game, and the changed queue cases) passed.
