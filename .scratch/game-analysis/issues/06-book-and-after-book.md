# 06: Book & after book: openings, costliest habit, book exits, first moves, dumbbell

Status: ready-for-human (built on `ga/06-book`; left for a human: merge, and a look at the body on real analysed data)

Blocked by: 05

## Spec

`.scratch/game-analysis/spec.md` (the Book & after-book items under "Aggregations" and "The page").

## What to build

The default focus's body, "Book & after book": the openings list (opening as side, games, score, accuracy after book), the chosen opening's four numbers (score, book depth, eval just after the book → at the middlegame, accuracy after book), "Your costliest habit" (the top hotspot with count ≥ 2: "Move 7: you play Nxe4 instead of Be7", how often, the cost each time, the played/best board pair, Show game opening ticket 05's dialog at that ply in the newest such game, Practise this line to `#/learn/<id>?node=…&band=…` from the games' book exit), "Who leaves the book" (stacked columns by move: you / opponent / line ended), "Your first moves on your own" (the after-book curve: the chosen opening in colour against your other openings in grey, k = 1..8, points under 3 games left out), "More hotspots" (the next three), and "After the book → middlegame" (the dumbbell: per opening with ≥ 3 games, the eval just after the book and at the middlegame's start, red when worse, blue when better). Minimal text; phone layout per the spec (opening chips in a row, stacked boards).

## Acceptance criteria

- [x] Pure `openingRows`, `hotspots` (grouping by position + move, count × mean cost ranking, the count ≥ 2 rule), `bookExits`, `afterBookCurve`, `dumbbell` with tests against the fixtures.
- [x] E2E over seeded rows: picking an opening updates every block; the costliest habit shows the expected move and boards; Show game opens the dialog at its ply; Practise links to the expected node and level; the habit card hides when no group has 2 games; an opening under 3 games has no dumbbell row.
- [x] 390px layout checked; minimal text; full check green.

## Files likely touched

`src/analysis/aggregate.ts`, new Book & after-book components and SVG charts (starting from the prototype's `charts.tsx` on `prototype/analytics`), `src/App.css`, `e2e/games.spec.ts`, `e2e/fakes/analysis.ts`.

## Comments

### As built (2026-11-10, agent)

- `src/analysis/book.ts` (+ test, pure): `openingRows` (games, score, book depth in moves, you-left share, eval just after the book and at the middlegame, accuracy after book; most games first), `hotspots` (your After-book moves graded inaccuracy or worse, by move key, a game once per group, newest first, count × mean cost; the newest game's ply, SAN, best SAN and the book exit of the newest game with a node), `habitAndMore` (the top group in ≥ 2 games; the next three of the rest), `hotspotTitle` / `hotspotMeta`, `bookExits` (moves 1–12+, you / opponent / line ended), `afterBookCurve` (k = 1..8, points under 3 games left out), `dumbbell` (openings with ≥ 3 games, `worse` at one decimal), `openingName`.
- `BookBody` (the default focus's body, keyed by the filters: openings as buttons, chips in a row on a phone; four tiles; the costliest habit with `BoardPair` (exported from `GameDialog`, `idPrefix` for its board ids), Show game through `showGame(id, ply)`, Practise this line through `learnHash(id, exit, 'practice')`; More hotspots with a small board each) and `BookCharts` (`BookExitsChart`, `AfterBookCurve`, `Dumbbell`: hand-written SVG with hover tips and legends; a dumbbell row picks its opening). `useWidth` moved to `src/components/useWidth.ts`.
- The headline insight reworded (decisions.md): "You lose most after the book: −0.5 a game, and 3 of your 6 losses turned there."; ties name every tied stage ("… after the book and in the middlegame: −0.5 a game each").
- E2E: `e2e/games-book.spec.ts` over its own nine fixtures (`analysedFixtures(now, specs)`; the fixtures gained optional `leftFirst` and `nodeId`).
