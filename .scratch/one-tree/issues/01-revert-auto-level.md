# 01: Revert auto-level, keeping the tolerant reader, the conversion and the Stockfish retry

Status: ready-for-human (built on `ot/01-revert`; left for a human: the merge into `feat/one-tree`. Built as specified, plus: celebrations at six-level ids fold like the index (no stale toast), and the account's game rows fold six-level ids but keep any other row as it was, since skipping rows broke the profile and games pages; e2e `e2e/progress-eras.spec.ts`)

Blocked by: none

Size: S–M (one commit; most of it is git, the reader is the only hand-written code)

## Spec

`.scratch/one-tree/spec.md` ("Ticket 01: the revert, keeping three pieces"); decisions.md; ADR 0008.

## What to build

The branch is back at the three-level app of `8fc2853` (three levels, the band picker, the three-level data and notes), plus three pieces of auto-level, and green. Steps, in one commit:

1. Restore code and data from `8fc2853`: `git restore --source=8fc2853 --staged --worktree -- src scripts api e2e` (this also deletes what the range added: `src/level/`, `src/progress/migrate.ts`, `src/components/LevelMenu.tsx`, `src/account/accountGames.ts`, `e2e/level*.spec.ts`, …). Leave `docs/`, `.scratch/`, `CONTEXT.md`, `CLAUDE.md` alone. Check `git diff --stat 8fc2853 -- src scripts api e2e` is empty before step 2.
2. Restore from `4c53035`: `src/level/convert.ts`, `src/level/convert.test.ts`, `scripts/stockfish.ts`, `scripts/stockfish.test.ts`, `scripts/__fixtures__/flaky-engine.mjs`.
3. Re-add the tolerant reader in the progress module and the account games reader: a record with six-level ids, a `legacy` hold or a `level` field loads, six-level ids folded onto the three-level id containing them, the hold folded back into the index, `level` ignored, any other unknown id dropped (an entry, a celebration) or skipped (a game); never the record rejected. Adapt `4c53035`'s `knownIndex` / `knownMastered` / game handling.
4. `SUMMARY_VERSION` 5 (with its doc comment: why it exceeds production's 4).

Commit message: `Revert auto-level (8fc2853..4c53035), keeping the tolerant reader, the conversion and the Stockfish retry`.

## Acceptance criteria

- [x] `git diff 8fc2853 -- src scripts api e2e` shows only: the five restored files, the reader changes (+ tests), the account games fold, `SUMMARY_VERSION`.
- [x] Unit: a phase-2 record (index at `1000-1200` and `1800plus`, a `legacy` hold at `u1400`, `level: { set: '1200-1400', … }`, bot games at `u1000`, `celebrated.mastered` at `1600-1800`) parses with every move kept, its index at `u1400` / `1800plus` (keys unioned), its games at `u1400`, nothing rejected; a record with an id no era knew loses only that entry.
- [x] Unit: a three-level record parses exactly as before (existing tests).
- [x] `src/level/convert.test.ts` and the Stockfish retry test pass.
- [x] `npm run lint && npm test && npm run build && npm run e2e` green.

## Files likely touched

Everything under `src`, `scripts`, `api`, `e2e` by the restore; by hand: `src/progress/progress.ts` (+ test), `src/account/games.ts`, `src/games/sync.ts` (+ test).

## Tests

The reader's era fixtures in `src/progress/progress.test.ts`; `src/games/sync.test.ts` on the version.
