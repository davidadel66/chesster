# 11: The bot game on Practice's shell

Status: ready-for-agent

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

(to fill in)
