# 01: Chess.com ratings on Lichess's scale, and games matched at the right level

Status: ready-for-human (built on `al/01-conversion`; left for a human: merge, and the demo: a sync of a real Chess.com connection re-matches its games, a rapid 1100 game landing at 1400–1800 on My Games)

Blocked by: none (can start immediately)

Size: S

## Spec

`.scratch/auto-level/spec.md` ("The conversion", "The level rule" first bullet, "Everywhere else": game matching and the re-match); ADR 0006.

## What to build

A pure, versioned conversion from a site, speed and rating to Lichess's scale (ChessGoals, July 2026: Chess.com rapid 0.74·r + 690, blitz 0.66·r + 765, daily and classical as rapid, bullet none; Lichess unchanged), with its source and uncertainty in the doc comment. `bandForRating` moves into the new level module and reads level ranges from `BANDS` (each level gains `min`). The game matcher, in the browser and the sync function, converts each game's rating by its site and speed before picking the game's level. `SUMMARY_VERSION` goes to 3 so every connection's next sync re-matches its stored games. Demoable: a Chess.com 1100 rapid game now lands at 1400–1800 on the Games page after a sync.

## Acceptance criteria

- [x] The conversion module: formulas at sample points (Chess.com rapid 400/800/1100/1500/2000, blitz likewise), Lichess identity, daily and classical as rapid, bullet none, `CONVERSION_VERSION` exported.
- [x] `bandForRating` takes a Lichess-scale rating, reads `BANDS[].min`, and returns `DEFAULT_BAND` for none; boundaries 1399/1400/1799/1800 tested.
- [x] `matchGame` converts: a Chess.com rapid 1100 game is matched at 1400–1800, a Lichess 1100 game at Under 1400, a bot game at its own level (tests in `match.test.ts`).
- [x] `SUMMARY_VERSION` 3; `sync.test.ts` and `api/sync.test.ts` show a version-2 cursor re-imports and overwrites.
- [x] Full check green.

## Files likely touched

New `src/level/convert.ts` (+ test), new `src/level/level.ts` (+ test, `bandForRating` only for now), `src/openings.ts` (`min`), `src/games/match.ts` (+ test), `src/games/sync.ts` (+ tests), `api/sync.test.ts`.

## Tests

Vitest only (pure modules and the sync plan).
