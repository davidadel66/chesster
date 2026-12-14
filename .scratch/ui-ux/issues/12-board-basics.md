# 12: Board basics: dots, check, colours, focus

Status: ready-for-agent

Blocked by: 05 (Explore's board column and `ExplorePanel` are restyled there; this ticket edits the same files)

Size: M

E2E port: 5312 (`E2E_PORT=5312 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (stories 19, 22; Solution 3).
- Plan items 3.1 (holds; implementation note: `paint` merges by spreading, so a dot set as `background` would wipe LAST_MOVE or SELECTED, and a capture ring as `boxShadow` would wipe the hint RING: draw dots as `backgroundImage` layers), 3.4 with its correction (Board passes no square colours, and the coordinates are hard-coded too: pass both through tokens; if the stage reads computed tokens, CLAUDE.md's `colors.ts` exception changes: ticket 29 records it), 3.5 with its correction (`inert` blocks pointer input too: use it only on GameDialog, StageViews and EngineShowcase; Explore keeps right-drag arrows; the opponent's 16 dead Tab stops in Practice remain unless handled another way).
- "Missing from the plan (verifier)": the opponent's 16 pieces as dead Tab stops in Practice. "What to skip": taking **your** pieces out of the Tab order (they are the keyboard path); reordering the DOM.
- The four board presets are picked by ticket 14's gear; here they exist and can be set by an attribute.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/focus-practice-d.png`, `focuswalk-__learn_italian_mode_practice-10.png`, `focuswalk-__learn_italian-10.png` (all in `.../sweep/shots/`), `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/shots/kbd-focus.png`, `kbd-after.png`; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/competitors/shots/lichess-dasher-board.png`; `research.json` competitors 1, cardless 10, sweep 5, critic 0.

## What to build

### Legal-move dots and a check glow (3.1)

- A pure helper, e.g. `destinations(fen, from)` in `src/components/boardMarks.ts` (Vitest): the squares the piece on `from` can move to, each marked as a quiet move or a capture (en passant counts as a capture), from chess.js `moves({ square, verbose: true })`; and `checkedKing(fen)`: the square of the king in check, or null.
- Tokens on `:root`: `--dest-dot`, `--dest-capture`, `--check`.
- **Practice** (`PracticePanel.tsx`): when your piece is selected (`selected`, `:174`) or being dragged (react-chessboard's `onPieceDrag`, available in 5.12.1), paint its destinations: a dot (`radial-gradient` as `backgroundImage`) on empty squares, a ring (`radial-gradient` ring, also `backgroundImage`) on captures. Only on your move. A dot is no hint: it shows every legal move, never the taught one.
- **The check glow** on the king in check: Practice, the bot game (`GamePanel.tsx`) and Explore (`lineView`'s `squareStyles`), as a `backgroundImage` radial glow.
- **Layering**: today `LAST_MOVE`, `SELECTED` and `WRONG` set `background` (`PracticePanel.tsx:57-59`; `GamePanel.tsx:22-23`; `lineView.ts:7`, `HIGHLIGHT`) and `paint` spreads (`PracticePanel.tsx:391-394`). Change those to `backgroundColor`, and draw dots, rings and the glow as `backgroundImage`, so every layer survives on one square (no shorthand/longhand mix, which React warns about). The hint `RING` stays a `boxShadow`.
- The bot game gets the same dots on your move.

### The board reads tokens; four presets (3.4)

- `Board` (`src/components/StudyBoard.tsx:29-45`, the only `<Chessboard>`) passes `lightSquareStyle: { backgroundColor: 'var(--square-light)' }`, `darkSquareStyle: { backgroundColor: 'var(--square-dark)' }`, and the coordinates' colours through `lightSquareNotationStyle` / `darkSquareNotationStyle` (each label in the other square's colour, from tokens), merged with the existing `ALPHA_NOTATION` / `NUMERIC_NOTATION` (`:19-20`).
- Four presets on `<html data-board="…">`: `wood` (default: today's `#f0d9b5` / `#b58863`), `green`, `blue`, `grey`. Each overrides `--square-light`, `--square-dark` and, if needed for contrast, `--last-move` and the coordinate colours. Absent attribute = wood. The colour literals live in `App.css` (`html[data-board='green'] { … }` blocks next to `:root`): the style test from ticket 01 must allow these override blocks.
- `MiniBoard` (`MiniBoard.tsx:7-8`) and `AnimatedBoard` already read the tokens: check they follow the preset.
- **The gallery stage** reads the computed tokens when a stage starts, in place of the constants `SQUARE_LIGHT`, `SQUARE_DARK` and `CARD_LAST_MOVE` (`src/gallery/stage/colors.ts:20-21`, `:30`; drawn in `Stage.ts:152` and `cards.ts:132-135`): a small `readBoardColours()` (getComputedStyle on `document.documentElement`), with the constants as fallbacks.

### Focus and Tab order (3.5)

- **A focus ring on the board**: `App.css:1644-1647` removes the outline on Practice's squares and pieces on purpose; replace it with a `:focus-visible` ring (2px `--accent-strong`, inset so it isn't clipped by `.board-wrapper`'s `overflow: hidden`). Check the other `outline: none` rules (`App.css:3179` `.win-dot`, `:5429` `.dumbbell-row`, `:5848` the Profile inputs): each keeps it only if it has a visible focus style of its own; add one where it doesn't.
- **`inert` on display boards only**: the boards that take no input at all: `BoardPair` (`GameDialog.tsx:130-155`, also used by `BookBody.tsx:148`), `StageViews.tsx:102`, `EngineShowcase.tsx:45`. `Board` gets an `inert` prop applied to `.board-wrapper`.
- **Pieces you can't move leave the Tab order**: react-chessboard renders every piece as a dnd-kit draggable with `tabIndex = 0` and `aria-disabled` when it can't be dragged (`node_modules/react-chessboard/dist/index.esm.js:3685-3720`, `Draggable` at `:5340-5355`), and passes no attributes through, so there is no option for it. In `Board`, a layout effect after every render sets `tabIndex = -1` on the wrapper's `[aria-roledescription="draggable"][aria-disabled="true"]` elements and back to `0` on the enabled ones (React doesn't re-apply an unchanged prop, so the change holds until a piece remounts). That takes the opponent's 16 pieces out in Practice, all 32 in Explore (arrows still work: no `inert`), and none of yours on your move. If it proves unreliable, leave it out and record why.
- **React Flow**: edges out of the Tab order (`edgesFocusable={false}` on `<ReactFlow>`, `TreeCanvas.tsx:161-174`); nodes stay focusable.
- **"Skip to controls"** in Practice: the first focusable element in `.practice-shell`, visually hidden until focused, moving focus to the foot's actions (give `.practice-foot-actions` an id).

## Acceptance criteria

- [ ] Vitest: `destinations` (a knight from g1 at the start; a pawn's capture; en passant; castling squares for the king; none for a pinned piece's illegal squares); `checkedKing` (in check, not in check).
- [ ] Playwright (Practice, Italian, your move): clicking your piece shows dots on its destinations (squares with a `backgroundImage`); a capture square shows a ring; the last-move tint is still there on its squares; dragging shows the same dots; the opponent's turn shows none.
- [ ] Playwright: a position with check (the bot game with the scripted engine, or an Explore node whose position gives check) shows the glow on the checked king.
- [ ] Playwright: with `document.documentElement.dataset.board = 'green'` (set by `addInitScript`), the Practice board's light and dark squares, a mini board in Explore's tree and the coordinates take the green values; with no attribute, wood.
- [ ] Playwright: Tab from the page's start in Practice reaches "Skip to controls" first; following it focuses the foot; tabbing through the board visits only your pieces (16 or fewer), each with a visible focus ring; in Explore no piece is a Tab stop and right-drag still draws an arrow.
- [ ] Playwright: the game dialog's boards and the Middlegame blunder boards are `inert`.
- [ ] axe (ticket 01's spec) still green.
- [ ] `npm run lint && npm test && npm run build && E2E_PORT=5312 npm run e2e` green.

## Files likely touched

`src/components/StudyBoard.tsx`, `src/components/boardMarks.ts` (new, + test), `src/components/PracticePanel.tsx`, `src/components/GamePanel.tsx`, `src/components/lineView.ts`, `src/components/ExplorePanel.tsx`, `src/components/GameDialog.tsx`, `src/components/StageViews.tsx`, `src/landing/EngineShowcase.tsx`, `src/components/TreeCanvas.tsx`, `src/gallery/stage/colors.ts`, `src/gallery/stage/Stage.ts`, `src/gallery/stage/cards.ts`, `src/App.css`, `src/styles.test.ts`, `e2e/app.spec.ts` or a new `e2e/board.spec.ts`.

## As built

(to fill in)
