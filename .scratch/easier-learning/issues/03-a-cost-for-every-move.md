# 03: A cost for every move

Status: done (merged into master at c4fa784)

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

- [x] Vitest: the bucketing (losses on both sides of 20, 30, 100 cp; mates both ways; a game-over tried position) and the reader.
- [x] Data test: full coverage in all 12 openings; no taught move in a table; values well-formed.
- [x] `npm run build-costs -- london` on a warm cache searches nothing new.
- [x] Each evals file stays small enough to load per opening (report the before/after sizes).
- [x] `npm run lint && npm test && npm run build` green.

## Files likely touched

`scripts/build-costs.ts` (+ a test of its pure parts), `scripts/stockfish.ts` (only if needed), `package.json`, `src/tree/types.ts`, `src/data/*.evals.json`, `src/data/*.evals.d.json.ts`, `src/data/opening-evals.test.ts`, `src/practice/consequence.ts` (+ test), `CLAUDE.md`.

## As built

- **The table** is `costs` in each `src/data/<id>.evals.json` (`CostTable` and `MoveCost` in `src/tree/types.ts`, optional on `EvalTable`; the evals shims declare `EvalTable`, so they type it unchanged): `{ screenDepth: 14, fullDepthBelow: 300, positions: { <positionKey>: { <uci>: cost } } }`. A cost is the centipawns the tried move loses against the taught move from your side, capped at ±1000 (negative: the engine prefers it), or `'allows-mate'` / `'misses-mate'`. `engine`, `depth` and `evals` are unchanged; `formatEvalsFile` (`scripts/costs.ts`) writes them as before and the costs one asked position a line.
- **The reader** is in `src/practice/consequence.ts`: `costOf(taught, tried, side)` (the bucketing the builder stores), `costVerdict(cost)` (`{ kind, loss }`: equal ≤ 20 cp = `TREE_PARAMS.pickMargin`, playable < 30, edge < 100, pawns, or the mate, loss null) and `readCost(costs, fenBefore, uci)` (the lookup by position; null for no entry, e.g. the taught move). `consequence()` now goes through `costOf` with the same output; it reads the table and gains `equal` in ticket 05.
- **The builder:** `npm run build-costs [-- <id>]` (`scripts/build-costs.ts`; pure parts `askedPositions`, `triedMoves`, `costPass`, `formatEvalsFile` in `scripts/costs.ts`, tested in `scripts/costs.test.ts`). Asked positions: your trunk moves, the root's first move, each node's move and each punish, by position with real clocks. It seeds from the depth-20 cache plus every committed evals file, screens the rest at depth 14, searches again at depth 20 whatever costs under 300 cp there (or "misses a mate"), and repeats passes until nothing is left; game-over positions are scored by `finishedEval`. Six workers. The depth-20 results go into the shared `scripts/.cache/evals-d20.json`, the screen into `evals-d14.json` (helpers `readEvalCache` / `writeEvalCache` in `scripts/engine-cache.ts`), both saved as it goes. `build-evals` keeps an existing table and writes through `formatEvalsFile`.
- **The run** (6 workers, a machine shared with other agents): 1,389 asked positions (per opening), 44,663 tried moves (44,222 distinct positions). Searched 39,951 positions at depth 14 and 21,733 at depth 20 (4,271 more came from the depth-20 cache); about 2 h 40 min in all (London alone 6.7 min, then the other eleven 127.6 min, then 24.6 min for the wider margin, then one position after the checkmate fix below). The margin moved from 200 to 300 cp after the first run (decisions.md): on 9,662 moves under a pawn at depth 20 the screen overstated a cost by up to 161 cp, and none of the 1,704 moves screened at 250–299 cp was under a pawn. `npm run build-costs -- london` on the warm cache: "searched 0 new positions at depth 14 and 0 at depth 20", file unchanged.
- **What the table says:** 3,141 moves equal (in 749 of the 1,389 positions some other move is), 1,253 playable, 9,018 some of your edge, 30,791 pawns, 151 allow a mate, 309 miss one (all in the Italian's punishes, where the punish mates).
- **A fix in the bucketing:** `costOf` scores a checkmate on the board as a mate in 0, so when the taught move mates at once and the tried one mates later the two compare by speed (it read "costs about 9 pawns", because `evalScore` puts a decided game far above any mate). One table entry changed (the Italian, `Qxf7#` taught, another forced mate tried); `consequence()` shares the rule.
- **Sizes** (file before → after; built chunk after, gzip): italian 22.0 → 85.2 KB (18.5 kB), ruy-lopez 19.5 → 61.8 KB (13.9), scotch 14.4 → 55.5 KB (12.5), london 8.6 → 29.4 KB (6.8), queens-gambit 14.1 → 47.6 KB (11.1), kings-pawn 33.0 → 107.9 KB (24.3), sicilian 27.4 → 82.6 KB (17.8), french 24.9 → 79.7 KB (17.8), caro-kann 22.2 → 67.7 KB (14.8), scandinavian 28.1 → 94.9 KB (21.3), queens-pawn 20.5 → 65.0 KB (14.2), dutch 16.6 → 48.2 KB (10.0). The evals chunks were 1.7–3.7 kB gzip before; after, each is about the size of the opening's tree or notes chunk.
- **Data test** (`src/data/opening-evals.test.ts`, all 12): the table's positions are exactly the positions of `yourMoveKeys` + `punishKeys`; each lists every legal move but the taught ones; no taught move appears; values are integers in ±1000 or a mate token; `screenDepth` < `depth` and `fullDepthBelow` ≥ 100; where two moves are taught at one position (once, in the French), the evals hold the position after each.
- **Deviation:** none from the ticket's list; `scripts/engine-cache.ts` and `scripts/build-evals.ts` were touched too (the cache helpers; keeping the table). Docs: `CLAUDE.md` Commands and Gotchas.

## Comments

- 2026-12-13: merged into master at c4fa784 (merge of `feat/easier-learning`, at David's request); closed.
