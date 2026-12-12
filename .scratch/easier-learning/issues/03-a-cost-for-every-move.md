# 03: A cost for every move

Status: ready-for-agent

Blocked by: none

Size: M (most of it engine time)

## Spec

`.scratch/easier-learning/spec.md` (Solution 3, "The cost data"); `decisions.md` (20 cp at `ENGINE_DEPTH`; punish positions included); ADR 0009 (the 20 cp margin, `pickMargin`). Evidence: the review's §3, and `consequence-coverage.mts`, `alts.mjs`, `verify/cachecov.mjs` in `/private/tmp/claude-501/s/352680249200/scratchpad/learning-ux/` (read only).

## What to build

Data and scripts only; the app reads it in ticket 05.

- A script (`npm run build-costs [-- <id>]`, `scripts/build-costs.ts`, following `build-evals.ts`' shape and `openings-cli`) that, for every position where Practice asks you for a move (each of your moves, the root's first move if any, and each punish), evaluates every legal move other than the taught one and stores how much it loses against the taught move, from your side.
- **Engine time.** A full depth-20 search is about 3 s a position on one worker and there are about 30,000 tried positions. So: seed from `scripts/.cache/evals-d20.json` (the build caches, git-ignored, already copied into this worktree) and the committed evals; screen the rest at a lower depth; re-search at `ENGINE_DEPTH` every move whose screened loss is under 100 cp + a safety margin you choose and justify (so "equal", "playable" and "edge" are all decided at depth 20 against the taught move's depth-20 eval). Use the pool in `scripts/stockfish.ts` (`evaluateAll`), 6 workers at most (other work runs on this machine), with its retries. Cache results by positionKey and depth under `scripts/.cache/` so a rerun only searches what's missing. Game-over positions get `gameOverResult`, never `{ mate: 0 }`.
- **The table**, compact, in each `src/data/<id>.evals.json` as a new optional top-level field (or a new file only if you can show the evals file is the wrong place): keyed by the asked position's `positionKey`, then the tried move's standard UCI, the value enough for `consequence()`'s kinds (equal ≤ 20 cp, playable < 30, edge < 100, pawns, allows-mate, misses-mate). Record the screening depth in the file. Keep the file's existing `engine`/`depth`/`evals` unchanged. Update `EvalTable` (`src/tree/types.ts`), the evals shims (`src/data/<id>.evals.d.json.ts`) and `opening-evals.test.ts` so the field is typed and checked.
- **A pure reader** in `src/practice/consequence.ts` (or beside it) that turns a table entry into the loss/kind `consequence()` will use: Vitest only, no UI change here.
- A data test: every asked position in all 12 trees has an entry for every legal move but the taught one; the taught move never appears.
- Run it for all 12 openings and commit the data. Report the time taken and the number of positions searched at each depth.
- Docs: the command in `CLAUDE.md`'s Commands; the data rule in Gotchas (what the table holds, at what depths, regenerated after `build-tree`).

## Acceptance criteria

- [ ] Vitest: the bucketing (losses on both sides of 20, 30, 100 cp; mates both ways; a game-over tried position) and the reader.
- [ ] Data test: full coverage in all 12 openings; no taught move in a table; values well-formed.
- [ ] `npm run build-costs -- london` on a warm cache searches nothing new.
- [ ] Each evals file stays small enough to load per opening (report the before/after sizes).
- [ ] `npm run lint && npm test && npm run build` green.

## Files likely touched

`scripts/build-costs.ts` (+ a test of its pure parts), `scripts/stockfish.ts` (only if needed), `package.json`, `src/tree/types.ts`, `src/data/*.evals.json`, `src/data/*.evals.d.json.ts`, `src/data/opening-evals.test.ts`, `src/practice/consequence.ts` (+ test), `CLAUDE.md`.
