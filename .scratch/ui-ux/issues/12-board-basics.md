# 12: Board basics: dots, check, colours, focus

Status: done (merged into master at 9773af5)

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

Branch `feat/ui-ux-12`. Shots: BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/12/before/`, AFTER `.../built/12/after/` (script `.../built/12/board.shots.ts`, `SHOTS=before|after npx playwright test -c .../built/12/playwright.config.ts`, reduced motion): Practice with the knight picked after 2…Nc6 at 1440×900, 1366×650, 390×844; the Sicilian as Black; a drag; a piece in focus; the skip link in focus; Explore on 7.Qf3+ at 1440×900 and 1366×650; the bot game; the green, blue and grey presets on Practice, green on Explore and the gallery, blue on the landing; and (after only) the bot's 7…Bxc3+ with the king and the b-pawn picked.

### Dots, rings and the check glow (3.1)

- `src/components/boardMarks.ts` (pure, `boardMarks.test.ts`): `destinations(fen, from)` (chess.js `moves({ square, verbose })`, one entry per square, so a promotion is one square; `capture` for a capture or en passant; none for an empty square or the side not to move), `checkedKing(fen)` (the side to move's king when `inCheck()`, else null), and the board's layers: the tints `LAST_MOVE`, `SELECTED`, `WRONG` as `backgroundColor`; the marks `DEST_DOT` (a 30% dot, `radial-gradient(circle closest-side, …)`), `DEST_CAPTURE` (a ring at 80–95% of the half square, round the piece taken) and `CHECK` (red to 30% of the half-diagonal, fading out by 80%, so it shows round the king and not just under it) as `backgroundImage`. `paintSquares(layers)` merges `[square, style]` layers in order: a later colour or shadow replaces an earlier one, images stack with the later on top (CSS lists it first). `destinationLayers(fen, from)` and `checkLayers(fen)` build the marks.
- Tokens on `:root`: `--dest-dot` and `--dest-capture` (`rgba(28, 25, 23, 0.2)`, the ink at 20%: dark enough on light and dark squares of every preset, quiet beside the pieces), `--check` (`rgba(220, 38, 38, 0.85)`).
- **Practice** (`PracticePanel`): the layers are last move < picked piece < wrong flash, then on your move the picked piece's (or the piece held in a drag: `onPieceDrag` sets `dragFrom`, `onPieceDrop` and `onPieceDragCancel` clear it) dots and rings, then the check glow, then the hint's rings (still a `boxShadow`). No dots off your move (the replay, the opponent's reply, a stop): `destinationLayers` is only asked on your move, and dragging and picking are off then anyway.
- **The bot game** (`GamePanel`, on Practice's shell since ticket 11): the same layers (last move once the game has one, picked piece, dots and rings on your move, the glow). Its foot is `PracticeFoot` too, so it carries the `practice-actions` id; it has no skip link (the ticket asks for Practice's).
- **Explore** (`lineView`): the last move's squares and the glow when that move gave check (`paintSquares`).
- The display boards (`GameDialog`, `StageViews`, `EngineShowcase`) keep their own `background` last-move constant: nothing layers there, and their files belong to tickets 09/06 (left alone to keep merges small).

### Board colours from tokens; presets (3.4)

- `Board` passes `lightSquareStyle` / `darkSquareStyle` as `var(--square-light)` / `var(--square-dark)` (react-chessboard's defaults are wood literals). The coordinates already read `--coord-on-light` / `--coord-on-dark` (ticket 01: dark on both squares, ≥ 4.5:1), so a preset only overrides those tokens.
- `App.css`, beside `:root`: `html[data-board='green']` (`#ebecd0` / `#779556`, coordinates `#4b6130` 5.7:1 and `#142009` 5.0:1, and a yellow `--last-move` `rgba(246, 226, 76, 0.55)`, since the default yellow-green vanishes on green), `html[data-board='blue']` (`#dee3e6` / `#8ca2ad`, coordinates `#3b5260` / `#13222b`, 6.3 / 6.1:1), `html[data-board='grey']` (warm grey `#e6e3dd` / `#a39e95`, coordinates `#4f4a43` / `#1f1c18`, 6.9 / 6.4:1). Wood is `:root`'s, for no attribute, `wood`, or any unknown value. Nothing sets the attribute yet: ticket 14's gear will (`chess-tree:prefs`).
- `MiniBoard` and `AnimatedBoard` already read the tokens: they follow (e2e checks a mini board in Explore's tree).
- **The gallery stage**: `readBoardColours(read?)` in `src/gallery/stage/colors.ts` (`colors.test.ts`) reads `--square-light`, `--square-dark` and `--last-move` from `getComputedStyle(document.documentElement)` once per `Stage` (a class field), each falling back to its constant; the 3D board's last-move plane takes the colour and alpha split from `--last-move` (hex or rgb/rgba; anything else, the old constant). The board top (`Stage.ts`) and the reply cards (`drawCard` / `cardTexture` take the colours as a third argument) draw with them. **For ticket 29**: CLAUDE.md's `colors.ts` exception now reads "the stage's own colours, plus the board's square and last-move colours as fallbacks for the tokens it reads when it starts".
- `src/styles.test.ts`: colour literals only in `:root` and the board presets (`html[data-board='…']` blocks hold tokens only); the presets are exactly green, blue and grey, each setting both squares and both coordinate colours.

### Focus and the Tab order (3.5)

- **The focus ring**: the old `.practice-board [data-square] *:focus { outline: none }` is gone. Every board's pieces: `:focus` no outline (a click), `:focus-visible` a 2px `--accent-strong` outline at `-2px` offset (inside the square, so `.board-wrapper`'s `overflow: hidden` doesn't clip it).
- The other `outline: none` rules each have a focus style of their own, so they stay: `.win-dot` (its mark's stroke turns `--accent-strong`), `.dumbbell-row` (full opacity and the label underlined; ticket 09 restyles My Games), the Profile inputs (accent border and `--shadow-focus`).
- **Pieces you can't move leave the Tab order**: `usePieceTabStops` in `StudyBoard.tsx`. Not a layout effect per render, as the ticket sketched, but a `MutationObserver` on the wrapper (set up once in a layout effect, plus one pass at mount): react-chessboard remounts pieces and dnd-kit flips `aria-disabled` in renders of its own (animations, a drop) that never re-render `Board`, which a per-render effect would miss. It watches `childList` and the `aria-disabled` attribute, and sets `tabIndex` -1 on disabled pieces, 0 on the others; the `tabindex` it writes isn't watched, so it can't loop, and React doesn't write the prop again while its value (0) is unchanged. Practice: 16 stops on your move (yours), none during replays and replies. Explore: none (arrows still work: no `inert`). The bot game: yours on your move.
- **`inert`**: `Board` takes `inert`, set on `.board-wrapper`; used by the game dialog's `BoardPair` (and so BookBody's live pair, though BookBody uses the `still` mini boards), the Middlegame / Endgame blunder pairs (`StageViews`) and the landing's engine board (`EngineShowcase`).
- **React Flow**: `edgesFocusable={false}`; the positions (nodes) stay stops.
- **"Skip to controls"**: an `<a class="skip-link" href="#practice-actions">` as `.practice-shell`'s first child, visually hidden until focused, then a small pill at the shell's top left (an overlay: `--surface`, `--shadow-pop`, `--radius-control`); `.practice-shell` is `position: relative` for it (absolute, so it takes no grid column). Its click prevents the default (the hash is the route) and focuses the foot's first enabled button, else the foot's actions (`id="practice-actions"`, `tabIndex={-1}`, exported as `PRACTICE_ACTIONS_ID` from `PracticeFoot`).

### Tests

- `src/components/boardMarks.test.ts` (15): destinations (knight from g1, a pawn's capture, en passant, castling squares, a pinned knight and a pinned bishop, a promotion once, none for an empty square or the side not to move), `checkedKing` (Black and White in check, none), `paintSquares` (a tint under a ring, a later tint over an earlier one with images stacked, a shadow beside an image), the layer builders.
- `src/gallery/stage/colors.test.ts` (3): a preset's tokens, the fallbacks, the 3D tint's colour and alpha.
- `src/styles.test.ts` (+2): colour literals only in token blocks; the three presets.
- `e2e/board.spec.ts` (new, 8): Practice dots and rings (knight on f3 after 2…Nc6; another piece; put down; a drag; nothing on the opponent's turn; 5.exd5's ring over 4…d5's tint); Explore's glow on 7.Qf3+; the bot game with a scripted bot playing 7…Bxc3+ (the glow on e1, the b-pawn's one capture, the king's two squares, picked and in check on one square); the green preset (Practice squares, coordinates, an Explore mini board), blue and grey and an unknown preset; Practice by keyboard (skip link first in the shell, Enter lands in the foot and the route stays, 16 stops on the board, each with the ring); Explore by keyboard (no piece and no edge a stop, nodes are, a right-drag draws an arrow); the inert display boards (Middlegame blunder pair, the game dialog).
- The "opponent's turn" check reads the status and the squares in one `evaluate` right after a click, inside the 550 ms reply: a timing test; under heavy load it could miss the window.
- The presets are set in the e2e by an init script that waits for `<html>` (a MutationObserver on `document`): an init script runs before the parser has made the element, so setting `dataset.board` at once does nothing.

### Two-way doors decided here

- **Dot and ring look**: one ink colour at 20% for both (the calm look: no green as on Lichess, no grey-blue); a 30% dot; a ring round the taken piece rather than corner triangles. Tokens, so ticket 22 (dark) and the owner can retune them.
- **The glow under a picked king**: the selection tint and the glow sit on one square (tint under, glow over), which reads purple-red. Left as is: the selection is momentary.
- **Preset colours** (green, blue, grey) and their coordinate inks were picked here, checked at ≥ 4.5:1; grey is a warm grey to sit with the app's warm palette. Only green overrides `--last-move` (yellow); `--select` stays blue on every preset (visible on blue's light squares; blue's dark squares darken it).
- **MutationObserver instead of a per-render layout effect** for the Tab stops (see above). The ticket's fallback ("if unreliable, leave it out") wasn't needed.
- **The focus ring applies to every board**, not only Practice's (`.board-wrapper` pieces): the bot game's pieces are stops too, and Explore's and the display boards' aren't.
- **Skip link lands on the first enabled button** in the foot (Hint, else Skip, else Next or a stop's action) rather than on the foot itself, so Enter then presses something; the foot (`tabIndex=-1`) is the fallback. Its click prevents the default because the hash is the route (a middle-click would open `#practice-actions`, the not-found page: accepted).
- **The display boards keep their own last-move constants** (`background`), and BookBody's `still` pair (mini boards) isn't marked inert: it has nothing to focus.
- **The 3D board's last-move plane follows `--last-move`** too (colour and alpha split), beyond the ticket's three constants, so green's yellow tint is the same on the stage.

### Checks

- After merging `feat/ui-ux` at ticket 18 (clean merge): `npm run lint` clean; `npm test` 89 files, 3092 passed (3 skipped); `npm run build` clean; `board`, `a11y`, `start` specs 35 passed.
- After merging `feat/ui-ux` at ticket 15 (tickets 11 and 15 in): `npm run lint` clean; `npm test` 89 files, 3076 passed (3 skipped); `npm run build` clean. `E2E_PORT=5312 CI=1 npx playwright test` on `board`, `a11y`, `bots`, `practice-result`, `side-mark`, `games-stages` (59 passed), `daily-loop`, `credits`, `header` (33 passed) and `app.spec.ts -g "bot|Play on|practice"` (45 passed). The bot-game test now finds the board in `.game-shell` and the turn in `game-turn` (ticket 11 moved both).
- After merging `feat/ui-ux` at ticket 16: `npm run lint` clean; `npm test` 87 files, 3060 passed (3 skipped); `npm run build` clean.
- `E2E_PORT=5312 CI=1 npx playwright test e2e/board.spec.ts e2e/a11y.spec.ts e2e/practice-result.spec.ts e2e/games-stages.spec.ts e2e/bots.spec.ts e2e/side-mark.spec.ts`: 51 passed after the merge; `app`, `header`, `landing`, `chapters`, `tally`, `explore-sizes`: 145 passed, 1 failed under load (`reply chips: clicking one selects that child…`, a replay-timing assertion), which passed alone. Before the merge also `gallery`, `gallery-layout`, `games`, `games-book`, `landing` (115 passed) and `app`, `practice-result`, `bots`, `chapters`, `explore-sizes`, `header`, `side-mark`, `tally` (153 passed, 3 failed under load from parallel tickets' suites, all 3 passed alone: `branch replay: cancel and replay`, `zoom control`, `24b another opening`).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
