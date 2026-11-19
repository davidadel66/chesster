# 07: The sync's answer carries the games

Status: ready-for-agent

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
