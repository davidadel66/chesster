# 02: Your move is the engine's best played move; one pooled tree per opening in the builder

Status: ready-for-human (built on `ot/02-rule`; left for a human: the merge into `feat/one-tree`. Built as specified, plus: `BandId` gains `'all'` (one additive line in `src/openings.ts`, so `BandTree.bandId` and the stats file type the one entry without touching the app); `src/data/opening-tree.test.ts` compares the committed trees' params minus `pickMargin` with `toMatchObject` until ticket 05 rebuilds the data (restore `toEqual` there); `notes-todo`, `audit-moves` and `build-evals` keep looping over `bands`, which reads the one entry and still runs on the three-level data until ticket 05)

Blocked by: 01

Size: M

## Spec

`.scratch/one-tree/spec.md` ("The your-move rule", "The tree format"); decisions.md; ADR 0009.

## What to build

The builder teaches your move by the new rule and builds one tree per opening from all rating groups pooled. Your move: among the moves played in at least 5% of the position's games (where the line continues, those with at least `minGames` games first), the engine's best by `povScore`; the most played of the candidates within 20 cp (inclusive) of the best wins; equal games to explorer order; no 5% move → the most played; missing or non-finite scores never win; no evaluator → the most played candidate. The 45% score rule and the veto go (`minLearnerScore`, `maxLearnerLoss`, `minCandidateShare` removed; `pickMargin` 20 added); `[pick]` is logged when the taught move isn't the most played. `buildOpeningTree` takes the pool (`TREE_RATINGS`, the nine groups) and returns `bands` with one entry `{ bandId: 'all', label: 'All ratings', ratings }`; mistakes as today from the pooled positions. The scripts follow: `build-tree` builds the pool, `build-stats` writes one `all` entry per opening from pooled start/root positions, `notes-todo`, `audit-moves`, `build-evals` read the single entry. No data is rebuilt in this ticket (the app still reads the three-level data).

## Acceptance criteria

- [x] Unit (`src/tree/build.test.ts`, fixture explorer + fake evaluator): best wins; a within-20 cp candidate with more games wins; exactly 20 within, 21 not; anchored at the best (A best, B −15 more popular than A, C −30 most popular → B); a 4% engine-best move is never taught; where the line continues a 6%-share move under `minGames` loses to a 300+-game move, and at a leaf it may win; no 5% candidate → most played; NaN / missing scores; a mate for you beats any cp; no evaluator → most played; one `evaluateMany` per your-move position.
- [x] Unit: the built tree has one `all` entry with the nine ratings; every explorer call passes them.
- [x] The veto tests are replaced, not left skipped; the engine-veto behaviour no longer exists.
- [x] `TreeParams` has no `minLearnerScore` / `maxLearnerLoss` / `minCandidateShare`; `tsc -b` (the tools config too) passes.
- [x] Full check green (the app and data are untouched).

## Files likely touched

`src/tree/build.ts` (+ test), `src/openings.ts` (`TREE_PARAMS`, `TREE_RATINGS`), `src/tree/types.ts` (comments), `scripts/build-tree.ts`, `scripts/build-stats.ts`, `scripts/notes-todo.ts`, `scripts/audit-moves.ts`, `scripts/build-evals.ts`.

## Tests

Vitest only; no network, no engine.
