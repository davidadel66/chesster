# 07: The Middlegame and Endgame views

Status: ready-for-human (built on `ga/07-mid-end`; left for a human: merge with 06, and a look at the Middlegame and Endgame views on real analysed data)

Blocked by: 05

## Spec

`.scratch/game-analysis/spec.md` (the Middlegame/Endgame items under "Aggregations" and "The page").

## What to build

Focusing Middlegame or Endgame in the strip shows that stage's view: four numbers (accuracy, eval change a game, errors + blunders per 100 moves, games reached), "Biggest blunders" (your four worst of the stage by winning-chance drop, each a played/best board pair with the date, opening and drop, and Show game opening ticket 05's dialog at that ply), "Errors by move" (your errors and blunders per 100 moves in 5-move bins, with each bin's stage mix as a thin strip), and "Eval by stage" (the eval change a game of all four stages as diverging bars, the focused one emphasised). A stage under 5 games shows only its title and "Not enough games yet". No trend over time, no blitz-against-rapid chart. Minimal text; phone layout per the spec.

## Acceptance criteria

- [x] Pure `blunders`, `errorsByMove` (and the stage view's numbers) with tests.
- [x] E2E over seeded rows: Middlegame and Endgame each show their known blunder and numbers; Show game opens the dialog at the blunder's ply; the too-few state for a stage under 5 games; switching back to Book + After book restores that body.
- [x] 390px layout checked; minimal text; full check green.

## Files likely touched

`src/analysis/aggregate.ts`, new stage-view components and SVG charts, `src/App.css`, `e2e/games.spec.ts`.

## Comments

### As built (2026-11-10, agent)

- `src/analysis/laterStages.ts` (+ test, pure; beside `aggregate.ts` rather than inside it, to stay clear of ticket 06 built in parallel): `stageNumbers` (accuracy, eval a game, errors + blunders per 100 moves, games reached, from the stage's `StageRow`), `blunders` (your four worst blunders of the stage, each the one-game dialog's `DrillMove` plus the played / best positions; ranked by the drop in winning chances each card shows, ties by the raw drop, then the newer game), `blunderMeta` ("8 Nov · Italian Game as White · winning chances −44%"), `errorsByMove` (12 bins of 5 moves, 1–5 … 56+, your moves, errors, blunders and stage mix each), `evalScale`.
- `src/components/StageViews.tsx`: `LaterStage` (the four numbers, Biggest blunders as played / best board pairs with Show game → `showGame(id, ply)`, Errors by move, Eval by stage), hand-written SVG charts with hover tips; Errors by move also carries a visually hidden table. `GamesAnalysis` renders it under the panel title when the focused later stage has enough games.
- Errors by move counts all your moves of the selection (the spec names no stage filter), so it is the same chart in both views; the stage-mix strip shows where each bin's moves fall. **A bin under 10 of your moves draws no bar** (`MIN_BIN_MOVES`, the prototype's guard against a rate over a handful of moves); not in the spec: David to confirm.
- Eval by stage: diverging bars on `--danger` (lost) / `--accent` (gained), the focused stage at full strength, the others at 40%; a stage under 5 games reads "–".
- Copies kept to avoid conflicts with ticket 06: `useWidth` (from `WinChart`) and the board pair (from `GameDialog`'s `BoardPair`); fold them into shared exports after both merge.
- `e2e/games-stages.spec.ts`; `e2e/games.spec.ts`'s strip test now looks only at the panel's `h2` (the views add `h3`s).
- Reviews: ranked by the shown drop (was the raw drop, so a won-zone blunder could rank above a costlier-looking one), the 56+ tick always labelled, a blunder bar keeps its rounded top when the error above it is too thin to draw, the blunder card built from `gameDrill` (no second copy of the move derivation), the after-positions computed once, the e2e allowing a card without a best board, a loss value kept clear of the stage names. Kept: the copies above; no guard for a row whose grades outrun the moves (`analysedGames` drops such rows).
