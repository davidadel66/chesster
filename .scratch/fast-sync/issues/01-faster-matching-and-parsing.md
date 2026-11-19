# 01: Faster matching and parsing, and the function's time limit

Status: ready-for-agent

Blocked by: none (start after `fix/silent-errors` is on master; rebase on it first)

Size: M

## Spec

`.scratch/fast-sync/spec.md` ("1. Faster matching and parsing", "Testing Decisions"); decisions.md; ADR 0010.

## What to build

A sync does the same work in a fraction of the CPU time, and stores exactly what it stored before.

- The matcher builds each tree's index once (cached per tree object), not once per game.
- Each game is replayed once: the site readers hand over SAN without replaying (Chess.com's read out of the PGN movetext by a tokenizer, Lichess's as it comes); one walk plays it on one board, decides the opening once the longest trunk's plies are played, stops there for a game in no opening, and for a matched game plays to the end for its stored moves while computing position keys only as far as the book walk goes.
- Games already stored are dropped by id before any tokenizing or replay, on both sites; the rated/standard/speed filter also runs first.
- `openingOf` and `matchGame` keep their contracts (the bot game panel and the e2e fixtures use `matchGame`).
- `vercel.json` sets the sync function's `maxDuration` to 60 seconds.
- `npm run bench-sync`: the seeded, offline fixture generator and timer described in the spec (`--games <file>` for a local export; that file is git-ignored).
- The fake database for Vitest logs its round trips (table and operation), and the sync tests assert the count for a nothing-new sync of one Lichess and one Chess.com connection: the baseline later tickets lower.

## Acceptance criteria

- [ ] `npm run bench-sync` on master's matcher and on this ticket's, same fixture: the total (parse + detect + match) is at most half. Both sets of numbers are in this ticket's `## Comments`.
- [ ] Unit: the walk's summaries for a committed sample of the fixture (at least 30 games, matched and unmatched, both sites, both sides) deep-equal the ones master's `openingOf` + `matchGame` produce (a golden file written on master before the change).
- [ ] Unit: the tokenizer's moves equal `pgnToUci`'s for every fixture game and for PGNs with clock comments, a promotion, both castlings, checks and mates, a result token, and a truncated or unreadable movetext (no moves, as today).
- [ ] Unit: a Chess.com month whose every game is stored tokenizes and replays nothing (assert through a counter the walk exposes for tests, or by a PGN that would throw if read).
- [ ] Unit: the index is built once for two games in the same tree (same object returned).
- [ ] `api/sync.test.ts`: the existing tests pass unchanged; a new one asserts the database round trips of a nothing-new sync (the number is written in the test and in the comments).
- [ ] `vercel.json` has the `functions` entry; `npm run build` passes.
- [ ] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/match.ts`, `src/games/import.ts`, `src/games/chesscom.ts`, `src/games/lichess.ts` (+ their tests, a `__fixtures__` golden), `api/_lib/sync.ts`, `api/_lib/fake.ts`, `api/sync.test.ts`, `scripts/bench-sync.ts`, `package.json`, `vercel.json`, `.gitignore`.

## Tests

Vitest, colocated (`src/games/*.test.ts`) and `api/sync.test.ts`. No UI change, so no new Playwright; the e2e suite must stay green (its fixtures call `matchGame` and `sanToUci`).

## Notes

- Vercel's limits page (https://vercel.com/docs/functions/limitations, dated 2026-08-24): with Fluid compute, 300 s default on every plan; Hobby's maximum is 300 s. Don't contact Vercel; the owner confirms Fluid compute is on in the project.
- Don't change what a summary contains.
