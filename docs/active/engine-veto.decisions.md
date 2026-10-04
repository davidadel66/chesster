# Decisions: engine-veto

## Veto only among commonly played White replies (share ≥ 2%), threshold 100 cp (David approved)
**Why:** A never-played engine move would have no Lichess data under it; 1.0 is the line where the taught move is clearly a mistake rather than a style choice.
**Date:** 2026-10-03

## E1: the usual pick is appended last to the candidates when it's below `minCandidateShare`
**Why:** The spec says "add popular if it isn't among them"; appending keeps the share-qualified candidates in explorer order (the tie-break) and the test-writer pins it.
**Date:** 2026-10-03

## E1: `gameOverResult(fen)` in `scripts/stockfish.ts`, shared by `build-tree`'s evaluator and `build-evals`
**Why:** A candidate White move can deliver mate (the Under 1400 Fried Liver has 9.Qf7#), and the engine client throws on `bestmove (none)`, which would abort `build-tree`. The evaluator scores game-over positions with chess.js as `{ result }` (checkmate = win for the side not to move, else a draw), the same rule `build-evals` already used inline; that copy now calls the helper.
**Date:** 2026-10-03

## E1: the veto evaluator caches by positionKey in `scripts/.cache/evals-d20.json`, seeded from `src/data/italian.evals.json`
**Why:** Same engine, depth, Hash, Threads and determinism (study-board §1.3), so the committed evals are valid cache entries; only the unshown candidate positions need the engine. The cache is rewritten after each `evaluateMany`, so an interrupted run resumes. (Review hardening: one `DEPTH` constant names the cache file and drives `evaluateAll`; the committed evals seed the in-memory cache automatically when their `depth` matches, so a fresh clone doesn't re-evaluate the showable positions; the file is written via `.tmp` + rename, and an unparseable file or any entry that isn't a valid `Evaluation` counts as missing.)
**Date:** 2026-10-03

## E1: `buildOpeningTree` now passes `log` through to `buildBandTree`
**Why:** The spec routes `[veto]` lines through the band build; `buildBandTree` logs nothing else, so the existing log output is unchanged apart from those lines.
**Date:** 2026-10-03

## E2: regenerated tree has 10 vetoes; band sizes unchanged in range (51 / 66 / 55)
**Why:** `build-tree` with the evaluator overrode 4 Under 1400, 4 1400–1800 and 2 1800+ picks (mostly to `Bxf7+` tactics, plus `c3`, `Nb5` and `Ng5`); every Lichess call was a cache hit. `build-evals` then added 8 positions (256 total). The notes now have 8 missing and 9 stale keys, which E3 resolves.
**Date:** 2026-10-03

## Review fix: the veto test is `!(gain >= maxLearnerLoss)` → keep the usual pick
**Why:** Written as a negated `>=`, a NaN score (a malformed evaluator result) can never veto; the plain `gain < max` form would let NaN through as a veto.
**Date:** 2026-10-03
