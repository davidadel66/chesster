# 11: The bot game on Practice's shell

Status: done (merged into master at 2a03eaa)

Blocked by: 02 (the shell's foot and the result in it; both change `App.tsx` and the shell CSS)

Size: L

E2E port: 5311 (`E2E_PORT=5311 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 18; Solution 2).
- Plan item 2.5 with its verifier correction: moving onto Practice's shell is fine (practice-fork recorded the old layout as out of scope, a two-way door), **but keep everything required**: gamification spec story 30 keeps the engine's licence and source link visible on the game screen (GPL-3.0); the result title ("You won"), the score (pawns lost per move, blunders, the worst-move board), the no-engine and error messages and the material rows each need a visible home. Only the turn status moves to the hidden live region.
- Plan 5.3's note: `.practice-counter-value` disappears with this ticket.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/game-s-0.png`, `game-s-1.png`, `game-s-2.png` (390: no board; `--practice-board-size` is `100vw − 388px`, about 2px), `game-d-0.png` … `game-d-2.png`, `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/shots/games-noengine.png`; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/shots/*` (four nested boxes); `research.json` sweep 2, cards 14.

## What to build

Today: `GamePanel` (`src/components/GamePanel.tsx`) renders the older board-and-340px-panel layout inside `main.app-body--practice` (`src/App.tsx:302-314`; CSS `App.css:1179-1275`, `:1415-1476`, `:1554-1610`, and `--practice-board-size`, `App.css:95-100`): a board column with label rows (`:246-277`), and a panel with the status (micro label, h2 title, sub), the actions (Resign, "Play this on Lichess", Leave game/Back), the score card (`practice-counter-*`, the worst move with a `MiniBoard`), the move list and the material rows.

Move it onto Practice's shell (`main.app-body--drill`, `.practice-shell`, as `PracticePanel` uses it):

- **Header** (`PracticeHeader`-like, above the board): the opponent "Bot · about 1300" (the strength label) in the line-name place; "Thinking…" (`game-thinking`) small beside it while the bot thinks; after the game, the **result title** in the serif face ("You won", "A draw", "You lost", "You resigned"; `game-status` keeps its id and `data-tone`) replaces it.
- **Board**: the 680 board (`--drill-board-size`; your side at the bottom); only your pieces drag (as today).
- **Foot** (`PracticeFoot`): left, one quiet line: during play nothing, or the no-engine / engine-error message ("No engine here …", "The engine stopped …", `game-sub`), or after the game "Your first 8 moves past the book, scored by the engine." (`game-scored`); right, text buttons: Resign (while playing), "Play this on Lichess" (`game-lichess`), Leave game / Back (`game-exit`, `data-primary` after the game).
- **The licence line** (`game-licence`: "Engine: Stockfish 19 lite · source", `GamePanel.tsx:269-274`, gamification story 30): always visible on the game screen, small and muted, under the foot (or under the header at the right). It must not move into a hidden region or a page you have to open.
- **Left panel (≥ 1100px)**: the game's moves as This line does (numbered rows; book moves muted, `data-book` kept; the last move current), heading "Game". Below 1100px: the moves as a one-row strip under the board (`LineStrip`-like) when nothing else is in the foot.
- **Right panel (≥ 1100px)**: the material rows (opponent on top, you at the bottom; in ticket 05's "+2 ♞" form if it has landed, `data-testid="material-{side}"` kept); after the game, the score: "pawns lost per move" and "blunders" as two numbers in the inline number role with labels above (`game-loss`, `game-blunders`), and the worst move (`game-worst`: its board, "{move} was the costliest: +0.3 → −1.2. Better was {san}.", `game-better`). Below 1100px the score sits under the foot and the material rows under the board's header/foot rows, in one column.
- **Live region**: the turn status ("Your move", "The book ends here", "Black thinks…", "Scoring your moves…") moves to a visually hidden `role="status"` region like Practice's `practice-live`; the result title stays visible.
- **No boxes**: no bordered panel, no counter cards, no list card; the shell's tint and spacing (card-less rules).
- **Remove the old layout**: `app-body--practice` and `--practice-board-size`, and the `.practice-*` classes only `GamePanel` used (`practice-area`, `practice-column`, `practice-label-row`, `practice-side`, `practice-panel`, `practice-status`, `practice-title`, `practice-sub`, `practice-actions`, `practice-counter*`, `practice-list*`, `game-score*`, `game-worst*`, `game-material`); grep before deleting (Practice's shell uses `.practice-shell`, `.practice-main`, `.practice-board`, `.practice-foot*`, `.practice-head*`, `.practice-rail*`).
- Phones: at 390 the board is the width minus the gutters (it is about 2px today).

## Acceptance criteria

- [ ] Playwright (`e2e/bots.spec.ts` green, updated): at 1440×900 the bot game shows the header, the 680 board, the foot with Resign, Play this on Lichess and Leave game, the licence line with its source link; the moves at the left; the material rows at the right.
- [ ] Playwright: after a game ends (scripted engine), the result title is visible ("You won" etc. with its tone), the score's two numbers and the worst-move board with "Better was" are visible; Back returns to Practice with the line's result as left (ticket 02).
- [ ] Playwright: with no engine (the 404 engine route), "No engine here" shows on the screen with Play this on Lichess and Back.
- [ ] Playwright: the turn status is announced in a hidden live region ("Your move" after the bot replies) and is not shown as visible text.
- [ ] Playwright at 390×844: the board is at least 340px wide; no sideways scroll; the foot's buttons and the licence line are reachable.
- [ ] `App.css` has no `app-body--practice`, `--practice-board-size` or `practice-counter` selector.
- [ ] `npm run shots` BEFORE/AFTER for the bot game at all four sizes (playing, and after the game); `npm run lint && npm test && npm run build && E2E_PORT=5311 npm run e2e` green.

## Files likely touched

`src/components/GamePanel.tsx`, `src/App.tsx`, `src/components/PracticeFoot.tsx`, `src/components/PracticeHeader.tsx`, `src/components/LinePanel.tsx` (reused for the game's moves, or a small `GameMoves`), `src/App.css`, `e2e/bots.spec.ts`, `e2e/app.spec.ts` (Play on tests).

## As built

Branch `feat/ui-ux-11`.

### What exists now, where

- **The shell.** `App` renders the game inside `main.app-body--drill` (`src/App.tsx`), and `GamePanel` (`src/components/GamePanel.tsx`) renders `.practice-shell.game-shell` with `data-wide` from 1100px, as `PracticePanel` does. The shell carries `data-testid="game-line"` and the game's SAN in `data-line` at every width (it was the moves `<ol>`). `useWide` moved from `PracticePanel` to `src/components/useWide.ts`, shared by both.
- **Header** (`.practice-head.game-head`): during play the bot's king (`SideMark`, 20px) and "Bot · about 1300" in the line name's serif place (`game-opponent`), with "Thinking…" small and muted beside it while the bot is to move (`game-thinking`). Once the game is over (from the last move or Resign, while it is still being scored), the result title replaces both: `h2[data-testid="game-status"][data-tone]`, "You won" (success), "A draw" (neutral), "You lost" / "You resigned" (danger).
- **Board:** the same `Board` at `--drill-board-size` (680 at 1440×900), your side at the bottom, only your pieces drag.
- **Foot** (`PracticeFoot`, which gains an optional `after` row): the left slot shows the no-engine / stopped line (`game-sub`, danger), or after scoring "Your first N moves past the book, scored by the engine." (`game-scored`, muted), or below 1100px the moves as one row (`game-strip`, scrolled to the last move, the book muted). The actions are text buttons: Resign (only while you can resign), "Play this on Lichess" (`game-lichess`, an `<a>` styled like the buttons), and Leave game / Back (`game-exit`). The `after` row holds your material (below 1100px) at the left and the licence at the right: "Engine: Stockfish 19 (GPL-3.0) · source" (`game-licence`, 12px muted, with the source link), always on screen.
- **Left rail (≥ 1100px):** `GameMoves`, "Game" over This line's rows (`.line-rows`, `.line-row`, `.line-move`; `data-testid="game-moves"`, each move `game-move` with `data-book`). The book is muted, the game is in ink with your moves strong, and the last move carries `aria-current="step"` and a 2px accent underline. The list is capped at the board's height and scrolls to the last move.
- **Right rail (≥ 1100px):** `.game-side`, as tall as the header gap plus the board: the opponent's `MaterialRow` level with the board's top edge, yours level with its bottom edge, and the score between them once it exists.
- **Score** (`GameScoreView`, `game-score`): two numbers in the inline number role (`.game-numbers dd`, Inter 600 24px, tabular) under eyebrow labels "Pawns lost per move" (`game-loss`) and "Blunders" (`game-blunders`), with a hairline between them. Under them, the costliest move (`game-worst`): its `MiniBoard` and "{move} was the costliest: +0.3 → -2.5. Better was {san}." (`game-better`). Below 1100px the score sits under the foot, with the board at 144px beside its line.
- **Live region:** `p.visually-hidden[role=status][data-testid="game-live"]` says "The book ends here", "Your move", "{Side} thinks…", "Scoring your moves…", the result, "No engine here" or "The engine stopped". Nothing visible shows the turn.
- **The texts** are pure: `gameView(moment)` and `scoredText(n)` in `src/game/view.ts` (+ `view.test.ts`) give the live text, the result and its tone, the foot's message, whether Resign shows, and the exit's label.
- **Removed:** `app-body--practice`, `--practice-board-size`, and every rule only the old layout used (`practice-area`, `-column`, `-label-row`, `-side`, `-thinking`, `-how`, `-panel`, `-status`, `-title`, `-sub`, `-actions`, `-counter*`, `-list*`, `game-score*`, `game-worst*`, `game-material`, `game-actions`). `src/styles.test.ts` checks they stay gone.
- **e2e:** `e2e/fakes/engine.ts` gains `installScriptedBot(page, answer)`: the worker posts each search to a route, the test answers it in Node, and a promise can hold the answer. It also gains `plainBot(evals, best)`: the first legal move, scored from a table. `e2e/bots.spec.ts` adds five tests: the 1440 layout, after a game (result, numbers, worst move, Back to Practice's result), no engine, the live region, and 390. Its three rating tests read `game-opponent`. `e2e/screens.ts`'s `bot-game` now plays with the scripted bot. The old fake answered `go movetime` with `bestmove (none)`, so the shot showed an engine error once the bot was to move. A new `bot-game-over` screen joins `npm run shots` and the axe check. Also updated: `e2e/side-mark.spec.ts` (the bot's name carries its king, the header chip yours) and the Play on test in `e2e/app.spec.ts` (the game replaces Practice's `drill-line`).

### After the review (branch `fix/ui-ux-panels`)

- **The rail and the strip are This line's** (`LinePanel` with `title="Game"`, `follow` and `testId="game-moves"`; `LineStrip` with `follow` and `testId="game-strip"`): the cells are `{ mine, replayed: i < book }`, so a move is `drill-move` with `data-replayed`; `GameMoves`, `GameStrip` and their `.game-moves` / `data-book` rules are gone. A long game's list scrolls and takes focus (axe's scrollable-region-focusable).
- **Board input is `useBoardInput` / `useTypedMove`** (`src/components/useBoardInput.ts`), shared with Practice and Masters; the piece picked belongs to its position.
- **`gameView` says more:** `result` is ADR 0015's `ResultLine`, `message` a string (always the danger tone: `.game-message`), and `thinking`, `canAnalyse` and `primary` ('exit' | 'lichess' | null) are decided there.
- **"Thinking…" shows only with the side panels** (`.game-thinking`); below 1100px the live region says it, so the header never grows and the board never moves as the bot thinks.
- **A bot move found after Resign is dropped,** and the game is scored and saved once (`ended`).
- **No score's numbers when no move past the book was scored:** the foot's muted line says so alone.
- **With "/" open below 1100px** the strip stays beside the field (narrower), so the licence stays on screen.
- **The costliest move's board is never under 96px;** the right rail scrolls on a short, wide window.

### Two-way doors decided

- **An engine that never loads reads "No engine here: it didn't load"** (status `no-engine`, from `EngineLoadError`). A browser without Worker/WebAssembly reads "No engine here: this browser can't run it", and an engine that fails after loading reads "The engine stopped". The acceptance asks for "No engine here" on the 404 route, and an engine that never arrived is "no engine" more than "stopped". The error's own text goes into the line's `title`, not on screen.
- **The result replaces the bot's name** (the ticket's "replaces it"), so "Bot · about 1300" is gone after the game.
- **The draw's tone is `neutral`** (it was `ink`), the same three tones as ADR 0015's line result.
- **Resign is hidden, not disabled,** once it can't be used. **The primary is Back after a game, and "Play this on Lichess" with no engine**, since it is the only way to play then.
- **The licence row is inside the foot** (`after`), within the foot's 56px reserve at desktop, so the 680 board still fits 1440×900 and every chrome budget of Practice holds. Checked at 1440×900, 1366×650, 1100×800, 1000×800, 820×1000 and 390×844: the licence is on screen in each.
- **Below 1100px the material sits in the board's own rows:** the opponent's at the header row's end, yours at the start of the licence row. This reads the ticket's "under the board's header/foot rows" as no extra rows, so the board keeps its size.
- **Book moves are muted by colour, not opacity** (Practice's replayed moves use 0.5 opacity). At 0.5 axe failed them at 2.0–3.3:1. The bot's moves past the book are in ink. The current move is an accent underline (selection rule 8), with 4px under the list so the last row's underline isn't clipped.
- **The worst-move board is as wide as the rail but at most the board's size minus 240px.** At 1366×650 a full-width board pushed "Better was" out of the rail.
- **Number columns size to their labels** (`auto auto`, `text-wrap: balance`): "Pawns lost / per move" in the 236px rail, one line on a phone.
- **"Your first move past the book"** for one move (it read "Your first 1 move").
- **The scored line stays in the foot's left slot**, as the ticket says, though the numbers are in the right rail. It wraps to two lines at 1366×650.

### Shots

`/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/11/before/` and `.../after/`, from `bot.shots.ts` in that folder. They show playing (two moves in) and over (resigned and scored, with a costliest move) at 1440×900, 1366×650, 1100×800 and 390×844, each also full-page. They add no engine at 1440 and 390, and after only: a long game (the rail scrolled), 1000×800 and 820×1000, and 2× details of the moves, the score and the foot. `npm run shots` output for `bot-game` (before and after) and `bot-game-over` (after) is in `.../built/11/npm-shots/`.

### Checks

After merging feat/ui-ux, including ticket 16, `npm run lint`, `npm test` (86 files, 3,046 tests) and `npm run build` are clean. Playwright with `E2E_PORT=5311`: bots (8), side-mark, practice-result and header (48 in all), a11y's bot-game and bot-game-over, and app.spec's Play on tests pass.

Each run on a fresh dev server lost its first test or first few to a cold first load: Explore or Practice not drawn within 5 s, before any game starts. The tests hit were rating tests, a side chip and a clean line. Each passed on a rerun (bots.spec alone: 8 of 8), so this is load and Vite's first optimisation, not this change.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
