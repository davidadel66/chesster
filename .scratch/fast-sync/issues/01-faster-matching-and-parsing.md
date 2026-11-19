# 01: Faster matching and parsing, and the function's time limit

Status: ready-for-human (built on `fs/01-matching`; left for a human: the merge into `feat/fast-sync`. Built as specified; see Comments for the numbers and three small deviations)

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

- [x] `npm run bench-sync` on master's matcher and on this ticket's, same fixture: the total (parse + detect + match) is at most half. Both sets of numbers are in this ticket's `## Comments`.
- [x] Unit: the walk's summaries for a committed sample of the fixture (at least 30 games, matched and unmatched, both sites, both sides) deep-equal the ones master's `openingOf` + `matchGame` produce (a golden file written on master before the change).
- [x] Unit: the tokenizer's moves equal `pgnToUci`'s for every fixture game and for PGNs with clock comments, a promotion, both castlings, checks and mates, a result token, and a truncated or unreadable movetext (no moves, as today).
- [x] Unit: a Chess.com month whose every game is stored tokenizes and replays nothing (assert through a counter the walk exposes for tests, or by a PGN that would throw if read).
- [x] Unit: the index is built once for two games in the same tree (same object returned).
- [x] `api/sync.test.ts`: the existing tests pass unchanged; a new one asserts the database round trips of a nothing-new sync (the number is written in the test and in the comments).
- [x] `vercel.json` has the `functions` entry; `npm run build` passes.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

`src/games/match.ts`, `src/games/import.ts`, `src/games/chesscom.ts`, `src/games/lichess.ts` (+ their tests, a `__fixtures__` golden), `api/_lib/sync.ts`, `api/_lib/fake.ts`, `api/sync.test.ts`, `scripts/bench-sync.ts`, `package.json`, `vercel.json`, `.gitignore`.

## Tests

Vitest, colocated (`src/games/*.test.ts`) and `api/sync.test.ts`. No UI change, so no new Playwright; the e2e suite must stay green (its fixtures call `matchGame` and `sanToUci`).

## Notes

- Vercel's limits page (https://vercel.com/docs/functions/limitations, dated 2026-08-24): with Fluid compute, 300 s default on every plan; Hobby's maximum is 300 s. Don't contact Vercel; the owner confirms Fluid compute is on in the project.
- Don't change what a summary contains.

## Comments

### Built (agent, 2026-11-19, branch `fs/01-matching`)

**What changed.** The site readers hand over SAN unplayed (`SiteGame` in `src/games/match.ts`; Chess.com's moves come out of the PGN movetext through `pgnSans` in `src/games/chesscom.ts`, Lichess's as they come). `walkGame` plays a game once on one board: the opening is decided after the longest trunk's plies (a game in none stops there), the book walk keeps FENs and position keys only as far as it goes, and a matched game is then played to its end for its stored moves. `openingOf` and `matchGame` keep their contracts and share that core. The tree index is cached per tree object (`treeIndex`, a `WeakMap`). `fetchChesscomGames` runs the rated/standard/speed filter and the stored-id check before it reads a PGN. `vercel.json` sets `maxDuration` 60 for `api/sync.ts`. The Vitest fake database logs its round trips (`FakeDb.log`).

**Bench** (`npm run bench-sync`; Apple M3 Pro, Node 24.2; the seeded fixture: 244 games, 82 in an opening, each in both sites' shapes; ms, first run, which is cold and builds the trees' indexes). "Before" is master's matcher (`toPlayedGame` → `openingOf` → `matchGame` at 5b117b8) on the same fixture.

| Fixture | | parse | detect | match | total |
| --- | --- | ---: | ---: | ---: | ---: |
| Chess.com month, 244 games | before | 642 | 743 | 634 | 2018 |
| | after | 6 | 40 | 263 | 309 |
| Lichess NDJSON, 244 games | before | 579 | 738 | 631 | 1948 |
| | after | 1 | 37 | 201 | 239 |
| Both | before | | | | 3966 |
| | after | | | | 548 (14%) |

Warm (median of 5 runs) the after totals are 242 and 239 ms. On two real archive months of a public account kept locally from the investigation (`--games`; 439 games, 84 matched; not committed): 4520 ms before, 681 ms after (first runs). What is left is chess.js playing the matched games' moves once (about 45 µs a ply).

**Identical output.** `src/games/import.test.ts` deep-equals the walk's summaries, and `openingOf` + `matchGame`'s, with `src/games/__fixtures__/walk.golden.json`: 35 fixture games (18 as a Chess.com month, 17 as Lichess rows; 12 in an opening, 6 as White and 6 as Black; 7 "you", 2 "opponent", 3 "line-ended"; 23 in none), written by master's matcher before the change. Rewriting the file with the new matcher gives the same bytes. Outside the suite: all 488 fixture games (164 summaries) and the 439 real games (84 summaries) give byte-identical JSON before and after.

**Database round trips of a nothing-new sync** (one Lichess and one Chess.com connection, one stored game each): **7**, asserted in `api/sync.test.ts`: the connections; then per site two reads of its stored ids (the page, and the empty page that ends the read) and the connection write. `auth.getUser` is not a table query and is not in the log.

**The time limit.** `"functions": { "api/sync.ts": { "maxDuration": 60 } }`. Checked on 2026-11-19 against https://vercel.com/docs/functions/configuring-functions/duration (last updated 2026-08-24): for frameworks other than Next.js and the like, "configure the `maxDuration` property of the `functions` object in your `vercel.json` file", keyed by the function's path or a glob (`api/test.js`, `api/*.js`); with Fluid compute the default is 300 s on every plan and Hobby's maximum is 300 s. https://vercel.com/docs/project-configuration/vercel-json#functions: an integer number of seconds between 1 and the plan's maximum. `functions` can't be combined with the legacy `builds` key (we have none). Not deployed or checked against Vercel itself.

**Deviations (small; say if any should go the other way).**
- Chess.com's per-sync game cap now counts a game whose PGN tokenizes but holds an illegal move; before, the reader replayed it, dropped it and didn't count it. Such a game is still never stored (`SiteGame.whole`). Chess.com doesn't serve such PGNs; keeping the old count would need the second replay back.
- `pgnSans` is stricter than asked where chess.js is: a move number with no move, text after the result and an unclosed comment read as no moves (as `loadPgn` throws on them), and variations are skipped although the archives have none.
- Lichess rows are all split into SAN (a string split) before the stored-id filter in `syncConnection`, because the cursor needs every fetched game's time; nothing is replayed for a stored game.

**Left for later.** `.vision/map.json` still names `positionsAlong` (gone; `replayOf` and `walkGame` replace it) under "Match and store": the map wants its update when the feature lands. `pgnToUci` and `sanToUci` stay exported as the tests' and e2e fixtures' helpers; the sync no longer calls them.

### Reviews (agent, 2026-11-19)

Three read-only reviews of ff19bef: standards, spec, correctness. The correctness review ran master's readers and matcher against the new ones on 31,232 inputs (the 244 fixture games in both shapes, every truncation at 0–24 plies, an illegal move injected at each of those plies on both paths, CRLF PGNs): 7,670 in an opening, no differing summary and no game stored by one and not the other.

Fixed:
- **A `"` inside a PGN header's value** (`[Event "Bob \"The\" Arena"]`): chess.js reads no game from it, `pgnSans` skipped the header and read the moves, so the game would have been stored. `pgnSans` now reads no moves unless each header is one quoted value; tested against `pgnToUci`.
- The walk's tests are `src/games/import.test.ts` (they were `walk.test.ts`, colocated with no module).
- The matcher's replay variable is `replay`, not `line` (CONTEXT.md keeps "line" for a path through a tree).
- A stray `gameId` assertion in the illegal-move test is gone.
- The nothing-new sync test also asserts that no ply is replayed, which pins "a stored Lichess game is dropped before any replay".
- The bench's header no longer calls the Lichess first run cold (the Chess.com run before it builds the indexes).

Rejected, with the reason:
- *`whole` should be read off the source*: the matcher would then know a site's quirk; the reader that knows its PGN reader's rule sets the flag.
- *`walkCount` is test instrumentation in the module*: the ticket allows it, and "one replay per game" has no other observable.
- *`Status:` should be the bare label*: this repo's built tickets carry the branch and the hand-off in that line (one-tree 01–04).
- *`band`, `--user`, `FIXTURE_USER` wording; the optional `side` argument of `toSiteGame`; `pgnToUci` kept for tests; the repeated `available` filter in the test and the bench; `generateFixture`'s defaulted count and seed*: existing names (`BandTree`), a site's username, or small costs not worth another seam.
- *The tokenizer test covers the golden's 18 Chess.com games, not all 244*: the suite stays small; the full set was compared outside it (above).
- *The "before" numbers can't be re-run from the repo*: `bench-sync` times the readers and matcher it is checked out with, and master's reader API (`toPlayedGame`) is gone; the before figures above came from master's `toPlayedGame` → `openingOf` → `matchGame` over the same generated fixture.
- *The bench's "parse" leaves out `JSON.parse` of the month and the NDJSON*: the same on both sides, and not what the ticket changes.
- *Only `*.games.json` / `*.games.ndjson` are git-ignored*: an ignore rule needs a name; the script's usage says which.

Known, on inputs Chess.com doesn't serve: a comment after the result, `1. ... e5`, CR-only newlines or headers on the moves' line read as no moves where chess.js reads the game; a leading BOM or a `--` null move the other way round (chess.js's PGN reader refuses them, the tokenizer and `move` take them).
