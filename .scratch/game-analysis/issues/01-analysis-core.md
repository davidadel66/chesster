# 01: The analysis core: Divider, winning chances, accuracy, grades, stages

Status: done 2026-11-10 (branch `ga/01-analysis-core`)

Blocked by: none (can start immediately)

## Spec

`.scratch/game-analysis/spec.md` ("Analysis core"), the source of truth; ADR 0005.

## What to build

The pure heart of game analysis, with no engine and no UI: given a game's moves, the evals of its positions (White's view), the best move at each and its book plies, `deriveAnalysis` returns every move's grade, the four stage boundaries, your per-stage totals (moves, accuracy, eval change, inaccuracies, errors, blunders), both sides' game accuracy and the turning point. Ported from Lichess so the numbers match Lichess: the Divider (scalachess `Divider.scala`, the mixedness table verbatim), winning chances and move accuracy (`WinPercent`, `AccuracyPercent.scala` with full-precision constants), game accuracy (volatility-weighted mean + harmonic mean, the windows padded as Lichess does), grades (`Advice.scala`, cp thresholds and mate rules; Lichess's "mistake" is our error). Demoable as a green test file that reproduces a real Lichess game's division and accuracies.

## Acceptance criteria

- [x] Divider: each trigger (≤ 10 pieces other than kings and pawns, a back rank under 4, mixedness > 150) starts the middlegame; the endgame (≤ 6) is looked for only after a middlegame; a middlegame not before the endgame is dropped; one full game's division equals Lichess's for that game (record the game id and Lichess's numbers in the test).
- [x] Winning chances and move accuracy match hand calculations and Lichess's examples; cp clamped ±1000, mate as ±1000; a move that doesn't lower Win% scores 100.
- [x] Game accuracy matches Lichess's for the recorded game within 1 point (from the same evals, entered as fixtures); stage accuracy uses whole-game windows.
- [x] Grades: each threshold (0.1 / 0.2 / 0.3 drop on the −1..1 scale) and each mate rule (created from −700 / −999, lost above +700 / +999) has a test; best when the move is the engine's best, else good.
- [x] Stage split: book longer than the Divider's middlegame; no middlegame; no endgame; empty After book; Book and After book always present, Middlegame/Endgame reached only when non-empty.
- [x] Eval change and move cost clamp at ±6 pawns, from your side; turning point only in games you didn't win and only on an error or blunder.
- [x] `npm run lint && npm run build && npm test` green.

## Files likely touched

New `src/analysis/` (divider, winning chances/accuracy, grades, stages, derive) with colocated `*.test.ts`; types beside `Evaluation` in `src/tree/types.ts` reused, not copied.

## Tests

Vitest only (node env). No UI.

## Comments

**2026-11-10, built** (`src/analysis/`: `winning`, `divider`, `accuracy`, `grades`, `stages`, `derive`; fixture `src/analysis/__fixtures__/lichessGames.ts`).

- Checked against two real Lichess games with Lichess's own analysis (https://lichess.org/HqjDTU4A, https://lichess.org/kAdOQKeh, fetched 2026-11-10 from the public API): the division (24/74, 14/35) is equal; both sides' game accuracy rounds to Lichess's exactly (84/79, 89/93; the criterion was within 1); every ply's grade equals Lichess's judgment.
- Two-way doors, both to match Lichess's source over the spec's wording:
  - The engine's best move is always graded **best**, before the cp and mate rules: Lichess gives advice only where its analysis has a better line (`info.hasVariation` in `Analysis.infoAdvices`), so a move that is the engine's own choice is never an inaccuracy even if the eval after it is lower (eval noise at a fixed node limit).
  - The grades' cp rule uses winning chances on the **raw** cp, as `CpAdvice` calls `WinPercent.winningChances` without the ±1000 ceiling; Win% and accuracy use the clamped cp, as `WinPercent.fromCentiPawns` does. The turning point ranks by the raw drop too (a forced mate as ±1), so moves above +1000 still rank.
- A finished position (`{ result }`) counts as a mate for the winner (Lichess's `MateGiven` / `Score.mated`) and a draw as 0 cp.
- `deriveAnalysis` also takes `side` and `result` (yours): the per-stage totals and the turning point need them.
- `summary.accuracyAfterBook` (yours over After book + Middlegame + Endgame) is in the derivation, since the formula doesn't combine stage accuracies afterwards.
- For ticket 03: the engine's eval of the initial position is `evals[0]` (Lichess uses a fixed 15 cp when it has none, so first-move accuracies can differ slightly from Lichess's); never store `{ mate: 0 }` (a finished position is `{ result }`).
