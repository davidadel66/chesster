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
