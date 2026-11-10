# 05: The games list and one game: stage bars, winning chances, error dots

Status: ready-for-human (built on `ga/05-games-list`; left for a human: merge, and a look at the list and one game on real analysed data)

Blocked by: 04

## Spec

`.scratch/game-analysis/spec.md` ("One game", "Phone", the `gameRow` and `gameDrill` aggregations).

## What to build

Under the focused stage, the Games list: date · site · speed, opening as side, result, accuracy, a bar of the game's four stages, the turning point ("17…Rc6 · Middlegame"); eight rows then "Show all {n} games". Clicking a game opens the one-game dialog at the first of your graded moves in the focused stage: header (date, site, speed, your rating v theirs, opening as side, result), the stage accuracies, the winning-chances line (your view) with stage bands, the book exit marked, dots on your inaccuracies, errors and blunders; clicking a dot shows its grade, "{stage}, move {n}. You played {SAN} · best was {SAN} · winning chances {a}% → {b}%" and the played/best board pair; ←/→ step between graded moves; a link to the game on its site. Its open-at-a-ply entry point is what tickets 06 and 07's Show game buttons use. Full screen at 390px; games as cards.

## Acceptance criteria

- [x] `gameRow` and `gameDrill` pure with tests (stage bar shares, turning point label, dot list, the ply to open at).
- [x] E2E over seeded rows: the list's columns and stage bars; Show all; opening a game lands on the right ply; clicking a dot changes the boards and the text; ←/→ step; the site link; Escape and Close close it.
- [x] 390px: games as cards, the dialog full screen, no horizontal scroll.
- [x] Minimal text; tokens for grade colours; full check green.

## Files likely touched

`src/analysis/aggregate.ts`, new games list and game dialog components (board pairs on react-chessboard, sized by a wrapper div), `src/App.css`, `e2e/games.spec.ts`, `e2e/fakes/analysis.ts`.

## Comments

### As built (2026-11-10, agent)

- `src/analysis/oneGame.ts` (+ test, pure; beside `aggregate.ts` rather than inside it, which is already long): `gameRow` (the stage bar's shares, the turning point "8…f6 · Middlegame", your game accuracy), `gameDrill` (your Win% at every position, the stage bands, the book exit, every move with SAN, best SAN and FEN, the dots on your inaccuracies / errors / blunders, the stage accuracies), `openPly` (your first graded move in the focused stage, else your first), `stepDot`, `moveSentence`, `gameUrl`, `gameDate`, `SITE_LABEL`.
- `GamesList` (under the focused stage: eight rows, then "Show all {n} games"; reset when the filters change), `GameDialog` (a native modal: header, stage accuracies, `WinChart`, the picked move's grade, sentence, ← / → buttons and keys, the played / best boards on react-chessboard through `Board`), `WinChart` (hand-written SVG: stage bands, 0/50/100 grid, the line and its area, the book exit, grade dots sized by grade, a crosshair with the move under the pointer).
- **Show game (tickets 06, 07):** `GamesAnalysis` holds `open: { game, ply }` (the game as opened, so a row the queue replaces neither closes nor reopens it); its `showGame(id, ply)` opens any analysed game (filtered or not) at a ply; pass it down to the stage bodies. A ply that isn't a dot still shows its move (an opponent's reads "They played"); ←/→ go on from it to the graded moves around it.
- Grade colours: `--grade-inaccuracy` / `--grade-error` / `--grade-blunder` on `:root` (validated with the dataviz checker; the yellow is under 3:1 on white, so dots also grow with the grade and the grade is always named). `data-stage` / `data-grade` set `--seg` / `--grade` anywhere.
- The book exit reads "out of book · move {n}" (whoever left). The dialog's stage accuracies list only the stages the game reached.
- The list's accuracy column is your whole-game accuracy (Lichess's number); the turning point is the summary's. On a phone (≤ 760px) each row is a card and the dialog fills the screen with the boards stacked (played above best).
- `e2e/fakes/analysis.ts`: fixture `fb` gains an inaccuracy after the book (`inaccuracy: StageName`), so one game has two dots to step between.
- Reviews (Standards, Spec, correctness): fixed the dialog reopening itself after its row was replaced, opponent plies said "You played", the drill built twice on a click (`openPly` reads the row alone), the list's memo never hitting, the hard-coded side / grade labels and marked-grade list (`SIDE_LABEL`, `GRADE_LABEL`, `MARKED`, `moveNumberAt`), the untyped dot radii, the tooltip's left edge, the book exit's "left book", accuracy before the stage bar (the spec's order), the four stage accuracies on a game without them, and a fixture guard for two mistakes on one ply. Kept: the name `gameDrill` (the spec's), `SITE_LABEL` beside `PLATFORM_LABEL` (that module pulls in the Supabase client; `oneGame.ts` stays pure for e2e), the `GameRow` view model, the Chess.com `/game/live/` link (daily games are never imported), one board when the move played was the best, and the generic `[data-stage]` / `[data-grade]` colour rules.
