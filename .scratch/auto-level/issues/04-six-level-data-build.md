# 04: Six levels: trees, evals and gallery stats rebuilt

Status: ready-for-human (built on `feat/six-levels`; left for a human: owner's call 3 in decisions.md (Under 1000 bot games filed at 1000–1200), and the merge, which waits for tickets 05 and 06)

Blocked by: 03 (phase 1 merged; work on a new branch `feat/six-levels`, merged only after 06)

Size: L (mostly machine time)

## Spec

`.scratch/auto-level/spec.md` ("Phase 2: six levels": the list, data, size); ADR 0007.

## What to build

`BANDS` becomes the six Lichess explorer groups (Under 1000 [0], 1000–1200, 1200–1400, 1400–1600, 1600–1800, 1800+ [1800, 2000, 2200, 2500]) with their `min` and `botRating`; `DEFAULT_BAND` becomes 1000–1200; `BandId` changes to the six ids (`1800plus` kept). Then rebuild every opening's data with the existing scripts: `npm run build-tree` (all openings; run in the background and log to `.scratch/auto-level/build-tree.log`), `npm run build-evals`, `npm run build-stats`. The notes stay for ticket 05, so the notes coverage test is the one expected red test on this branch; the app's legacy handling is ticket 06, so this branch isn't merged before 06.

## Acceptance criteria

- [x] `BANDS`, `DEFAULT_BAND`, `BandId` as above; `src/openings` tests updated.
- [x] Every `src/data/<id>.tree.json` has six levels; the tree and evals data tests pass (≥ 2 root replies per level, legal trunks, every position evaluated). A level that fails is reported in Comments with the fix (that opening's params for it) or a question for David.
- [x] `openings.stats.json` has every available opening at six levels; its test passes.
- [x] `npm run notes-todo` output recorded (count missing per opening) for ticket 05.
- [x] Sizes recorded in Comments: each tree file before/after, the stats file, the built per-opening chunk (raw and gzip), and the sync function's tree imports.
- [x] Every other test green, except notes coverage.

## Files likely touched

`src/openings.ts` (+ test), `src/data/*.tree.json`, `src/data/*.evals.json`, `src/data/openings.stats.json`, test fixtures that name old level ids.

## Tests

The existing data tests are the gate; no new tests beyond updated fixtures.

## Comments

**Built 2026-11-11/12 (agent).** `BANDS`, `DEFAULT_BAND = '1000-1200'` and `BandId` per the spec; `LANDING_BAND` moves to 1400–1600 (decisions.md). Every level of every opening branches (≥ 2 root replies; the thinnest is the French at 1800+ with 2, as before); no opening's params were changed.

**Timings.** Wall time 8 h 50 min (23:19 to 08:10), about 2 h of it lost to two Stockfish hangs and diagnosing them; the twelve tree builds took 5.1 h. Explorer: about 3.1 s a network call (the scripts' throttle), about 6,300 network calls and 1,500 cache hits; the White openings took 16–19 min each, the Black ones 32–47 min. Stockfish: the build-tree veto and mistakes run inside those minutes; `build-evals` took 19–63 s an opening (normal run). `build-stats` took 13 s (the explorer root calls were cached by build-tree). Stockfish's wasm build hung twice on long-lived processes (Scandinavian evals, the Queen's Pawn veto). The engine pool now retries a timed-out search on a fresh engine (`scripts/stockfish.ts`, commit 2c2631e).

**Positions per level** (Under 1000 / 1000–1200 / 1200–1400 / 1400–1600 / 1600–1800 / 1800+; before: Under 1400 / 1400–1800 / 1800+). Sizes in KB: tree file raw, minified + gzip -9, and the built chunk (raw / gzip, from `vite build`):

| opening | before | after | tree raw | tree gzip | chunk |
| --- | --- | --- | --- | --- | --- |
| italian | 51 / 66 / 55 | 52 / 45 / 56 / 65 / 55 / 55 | 155 → 295 | 14 → 22 | 164 / 22.9 |
| ruy-lopez | 62 / 42 / 50 | 58 / 57 / 61 / 49 / 58 / 50 | 131 → 286 | 11 → 21 | 156 / 21.5 |
| scotch | 53 / 55 / 56 | 38 / 50 / 47 / 50 / 59 / 56 | 141 → 254 | 12 → 18 | 139 / 19.0 |
| london | 37 / 51 / 53 | 45 / 36 / 44 / 45 / 55 / 53 | 112 → 221 | 8 → 13 | 124 / 13.7 |
| queens-gambit | 50 / 53 / 46 | 46 / 49 / 57 / 53 / 51 / 46 | 122 → 248 | 9 → 16 | 137 / 16.9 |
| kings-pawn | 108 / 132 / 131 | 100 / 104 / 101 / 118 / 124 / 131 | 317 → 583 | 28 → 50 | 333 / 51.4 |
| sicilian | 105 / 122 / 112 | 88 / 96 / 111 / 118 / 119 / 112 | 287 → 544 | 24 → 44 | 312 / 45.0 |
| french | 110 / 94 / 95 | 106 / 117 / 107 / 98 / 101 / 95 | 255 → 528 | 21 → 42 | 303 / 41.9 |
| caro-kann | 108 / 113 / 117 | 100 / 104 / 123 / 119 / 117 / 117 | 284 → 572 | 23 → 45 | 331 / 45.6 |
| scandinavian | 97 / 118 / 110 | 108 / 112 / 106 / 110 / 118 / 110 | 282 → 578 | 23 → 47 | 331 / 48.4 |
| queens-pawn | 114 / 143 / 133 | 104 / 119 / 124 / 138 / 136 / 133 | 322 → 621 | 25 → 48 | 355 / 48.7 |
| dutch | 97 / 104 / 107 | 94 / 100 / 108 / 112 / 113 / 107 | 246 → 503 | 18 → 36 | 281 / 36.5 |

Totals: trees 2.6 MB → 5.1 MB raw (221 KB → 407 KB gzip). The sync function imports every tree statically (`api/_lib/trees.ts`): 1.6 MB → 3.1 MB of minified JSON. Evals 355 KB → 492 KB. `openings.stats.json` 118 KB → 240 KB (built `openings.stats` chunk 108 KB, gzip 24.6 KB); it feeds the gallery and the landing's below-the-fold chunk. Each opening's chunk is still loaded lazily, one per opening visited.

**Thin or odd.** Nothing failed. At the lower levels the White trees stop earlier: London is depth 3 at every level below 1800+ (as Under 1400 was), and the Scotch has 3 root replies below 1400. The Scandinavian's answer to 2.e5 is 2…Nc6 at Under 1000 and 1000–1200; it was added to the drift guard (decisions.md).

**notes-todo** (for ticket 05; mistake and punish notes are optional): italian 44/291, ruy-lopez 75/330, scotch 35/258, london 20/156, queens-gambit 47/209, kings-pawn 119/571, sicilian 126/513, french 128/445, caro-kann 104/448, scandinavian 191/710, queens-pawn 163/500, dutch 54/341 notes missing (1,106 in all). Notes for moves no longer in any tree are now extra keys, which ticket 05 prunes.

**Checks.** `npm run lint` and `npm run build` pass. `npm test`: 4,254 pass; 36 fail, all in `src/data/opening-notes.test.ts`: coverage, order and no extra keys, 3 tests × 12 openings (ticket 05). `npm run e2e`: 195 pass.
