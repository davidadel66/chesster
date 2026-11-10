# 05: The games list and one game: stage bars, winning chances, error dots

Status: ready-for-agent

Blocked by: 04

## Spec

`.scratch/game-analysis/spec.md` ("One game", "Phone", the `gameRow` and `gameDrill` aggregations).

## What to build

Under the focused stage, the Games list: date · site · speed, opening as side, result, accuracy, a bar of the game's four stages, the turning point ("17…Rc6 · Middlegame"); eight rows then "Show all {n} games". Clicking a game opens the one-game dialog at the first of your graded moves in the focused stage: header (date, site, speed, your rating v theirs, opening as side, result), the stage accuracies, the winning-chances line (your view) with stage bands, the book exit marked, dots on your inaccuracies, errors and blunders; clicking a dot shows its grade, "{stage}, move {n}. You played {SAN} · best was {SAN} · winning chances {a}% → {b}%" and the played/best board pair; ←/→ step between graded moves; a link to the game on its site. Its open-at-a-ply entry point is what tickets 06 and 07's Show game buttons use. Full screen at 390px; games as cards.

## Acceptance criteria

- [ ] `gameRow` and `gameDrill` pure with tests (stage bar shares, turning point label, dot list, the ply to open at).
- [ ] E2E over seeded rows: the list's columns and stage bars; Show all; opening a game lands on the right ply; clicking a dot changes the boards and the text; ←/→ step; the site link; Escape and Close close it.
- [ ] 390px: games as cards, the dialog full screen, no horizontal scroll.
- [ ] Minimal text; tokens for grade colours; full check green.

## Files likely touched

`src/analysis/aggregate.ts`, new games list and game dialog components (board pairs on react-chessboard, sized by a wrapper div), `src/App.css`, `e2e/games.spec.ts`, `e2e/fakes/analysis.ts`.
