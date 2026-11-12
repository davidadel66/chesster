# 04: Six levels: trees, evals and gallery stats rebuilt

Status: ready-for-agent (long-running: hours of Lichess explorer calls and Stockfish; needs `LICHESS_API_KEY` in the worktree's `.env.local`, which the scripts load themselves; never print it)

Blocked by: 03 (phase 1 merged; work on a new branch `feat/six-levels`, merged only after 06)

Size: L (mostly machine time)

## Spec

`.scratch/auto-level/spec.md` ("Phase 2: six levels": the list, data, size); ADR 0007.

## What to build

`BANDS` becomes the six Lichess explorer groups (Under 1000 [0], 1000–1200, 1200–1400, 1400–1600, 1600–1800, 1800+ [1800, 2000, 2200, 2500]) with their `min` and `botRating`; `DEFAULT_BAND` becomes 1000–1200; `BandId` changes to the six ids (`1800plus` kept). Then rebuild every opening's data with the existing scripts: `npm run build-tree` (all openings; run in the background and log to `.scratch/auto-level/build-tree.log`), `npm run build-evals`, `npm run build-stats`. The notes stay for ticket 05, so the notes coverage test is the one expected red test on this branch; the app's legacy handling is ticket 06, so this branch isn't merged before 06.

## Acceptance criteria

- [ ] `BANDS`, `DEFAULT_BAND`, `BandId` as above; `src/openings` tests updated.
- [ ] Every `src/data/<id>.tree.json` has six levels; the tree and evals data tests pass (≥ 2 root replies per level, legal trunks, every position evaluated). A level that fails is reported in Comments with the fix (that opening's params for it) or a question for David.
- [ ] `openings.stats.json` has every available opening at six levels; its test passes.
- [ ] `npm run notes-todo` output recorded (count missing per opening) for ticket 05.
- [ ] Sizes recorded in Comments: each tree file before/after, the stats file, the built per-opening chunk (raw and gzip), and the sync function's tree imports.
- [ ] Every other test green, except notes coverage.

## Files likely touched

`src/openings.ts` (+ test), `src/data/*.tree.json`, `src/data/*.evals.json`, `src/data/openings.stats.json`, test fixtures that name old level ids.

## Tests

The existing data tests are the gate; no new tests beyond updated fixtures.
