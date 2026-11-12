# 02: The study app opens at your level, with the label to set it

Status: ready-for-human (built on `al/02-your-level`; left for a human: merge, owner's call 1 (built as recommended: the level you practised most, `mostPractisedLevel`, removable in one edit), and the demo: signed in with a Chess.com rapid 1100 history, `#/learn/italian` opens at "1400–1800 · Auto")

Blocked by: 01

Size: M

## Spec

`.scratch/auto-level/spec.md` ("The level rule", "Where the level is held", "The label and its menu"); ADR 0006; decisions.md (owner's call 1).

## What to build

`levelFor(games, set, now)` picks your level by the spec's rule (eligible games, Lichess first, the most-played speed over 90 days with its fallback, the newest rating, hysteresis of 3 clear games beyond 40 points, set level first, default without a rating). The progress record gains the defaulted `level` field (`set`, `setAt`, `auto` cache), merged by the later `setAt`. `Root` loads the account's games, computes your level, caches the Auto level, and passes the level and `onSetLevel` down. The study header's band chip becomes `LevelMenu`: "Under 1400 · Auto", a menu with "Auto · {level}" and the levels; picking sets your level (and switches the open page), Auto clears it. `DEFAULT_BAND` becomes Under 1400. A URL `band=` still wins for that page without changing your setting. Demoable: sign in with a Chess.com rapid 1100 history and `#/learn/italian` opens at 1400–1800 · Auto.

If David accepts owner's call 1 before this ticket starts, add "the level you've practised most" between your rating and the default.

As built: owner's call 1 is in, pending his confirmation (`mostPractisedLevel` in `src/level/level.ts`: the level whose indexed moves hold the most reviewed moves, a tie to the lower level; passed to `levelFor` as `practised`). The landing keeps showing 1400–1800 (`LANDING_BAND`): its §01 layout overflows with the Under 1400 tree's four branches.

## Acceptance criteria

- [x] `levelFor` unit tests: no games / bot only / bullet only → default; Lichess over Chess.com; speed by 90-day count, tie by newest, fallback to all games; newest rating reported; a series oscillating ±30 around 1400 never moves; three clear games move one level, the closest of the three; two clear then one not clear doesn't move; a set level wins.
- [x] Record: `level` defaults to all null for an old record; `setLevel` and `cacheAutoLevel` tested; `mergeProgress` keeps the later `setAt`.
- [x] Reader is tolerant: an unknown level id in the index, punish index or celebrations drops that entry; a game with an unknown level drops that game; the rest of the record survives.
- [x] `Root` loads the account's games once per sign-in and after a visit sync that changed something; until then it uses the cached Auto level; signed out it uses the record's games.
- [x] A level change while a study page is open doesn't reset it; picking from the label does switch it.
- [x] E2E (fake Supabase seeding games): Lichess rapid 1650 → "1400–1800 · Auto"; Chess.com rapid 1100 → 1400–1800; Chess.com rapid 800 → Under 1400; signed out → "Under 1400 · Auto"; set 1800+ → sticks across a reload and is saved to the fake account; Auto → back to the picked level; `?node=…&band=1800plus` opens 1800+ with your setting untouched.
- [x] Full check green.

## Files likely touched

`src/level/level.ts` (+ test), `src/progress/progress.ts` (+ test), `src/progress/merge.ts` (+ test), new hook in `src/account/` beside `visitSync.ts`, `src/Root.tsx`, `src/App.tsx`, `src/components/BandMenu.tsx` → `LevelMenu.tsx`, `src/openings.ts` (`DEFAULT_BAND`), `src/App.css`, `e2e/header.spec.ts` or a new `e2e/level.spec.ts`, `e2e/app.spec.ts` (tests that assumed 1400–1800 by default).

## Tests

Vitest for `levelFor`, the record and the merge; Playwright with `e2e/fakes/account.ts` seeding `games` summaries of given site, speed, side, rating and date.
