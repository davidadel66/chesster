# 05: Explore: holds at every size, card-less

Status: ready-for-agent

Blocked by: 01 (tokens, the one chip, the side marker)

Size: L

E2E port: 5305 (`E2E_PORT=5305 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 11; Solution 2).
- Plan items 2.1 and 2.2 with the verifier's corrections (2.1: the lever is height, not the tree column's width; chip min-widths can't fit five columns in about 406px. 2.2: the crash is only where the width term reaches 0, about 708px and below; keep "Couldn't load this opening." for real chunk failures and give render errors their own fallback; React Flow needs a refit when the tree drawer opens). Plan item 6.3 and the plan's per-screen row "Explore".
- chrome-walk E1 (chips clip the SAN: "3......"), E2 (boxes everywhere), E3 (the note card cut at 723px tall), E4 (420px: the page breaks).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/critic/shots/explore-1366x650.png`, `explore-1280x600.png`, `explore-1440x780.png` (in `.../critic/shots/`); `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/crash-390.png`, `crash-760.png`, `crash-1000.png`, `explore-d-1-node.png`, `explore-d-3-expanded.png`; the card-less prototype `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/explore-after.png` (its CSS: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/cardless.css`, "Explore" block: a prototype injected with `!important`; build it properly, never copy it). `research.json` sweep 0, sweep 10, cards 11–12, cardless 3, critic 4.

## What to build

Today: `.app-body--explore` is `minmax(var(--tree-w), 1fr) auto var(--side-w)` (`App.css:426-428`); the board column (`.study`, `App.css:440-450`) stacks the board (`StudyBoard`), the reply chips (`ReplyChips`, `--options-h` 40px) and the note card (`MoveNote` with `.note-below`, `--note-min-h` 104px). `--board-size` (`App.css:89-93`) is the least of 620px, `100vh − 64 − 28 − 14 − 40 − 14 − 104 − 16` and `100vw − 708`. At 1366×650 the height term gives 370px.

### Laptop sizes (2.1: the lever is height)

- On short windows, the note leaves the board column: below a height breakpoint (choose it so 1440×900 is unchanged; e.g. `max-height: 820px`), `MoveNote` renders in the moves panel (`.moves-panel`, under the opening block, `ExplorePanel.tsx:170-177`) instead of under the board, and `--board-size`'s height term drops the note's `14px + var(--note-min-h)`. At 1366×650 the board becomes about 474px (target ≥ 430). Render the note in one place only (choose by a media query hook like Practice's `useWide`, not by CSS duplication, so test ids stay unique).
- `.study` already scrolls (`overflow-y: auto`).
- The replies under the board read in full at any width (see the card-less row below; the chip SAN clip goes with the chips).

### Tablets and phones (2.2)

- Clamp the board: never 0px (the width term reaches 0 at about 708px). A floor such as `max(240px, …)` once the layouts below take over.
- **≤ 1180px: the tree becomes a tab.** The tree column is hidden; a "Tree" toggle (text button in the study header's centre or above the board) opens it as a drawer over the board column. When it opens, React Flow must refit: bump the canvas `focus` (`App.tsx:124-125`, `focusOn`) or call the refit `TreeCanvas` already does (`applyFocus`, `TreeCanvas.tsx:126-150`) once its size is known. Escape and a click outside close it.
- **≤ 760px: one column.** The board (full width minus the gutters, the eval bar beside it), the replies, the note, then the moves panel (material, opening, step icons, moves); no sideways scroll at 390.
- **A render-error fallback, separate from LoadError.** `ErrorBoundary` (`src/components/ErrorBoundary.tsx`) shows "Couldn't load this opening." for anything today. Wrap `loadOpening`'s rejections in a named error (e.g. `class OpeningLoadError extends Error` in `src/data/registry.ts`); `ErrorBoundary` reads the error in `getDerivedStateFromError(error)`: an `OpeningLoadError` keeps `LoadError` (Retry reloads); any other error shows its own short fallback ("Something went wrong on this page." with Reload and a link to `#/`). Styled with the tokens, on the page (no card).

### Card-less Explore (6.3; plan per-screen "Explore")

- **The note as text under a hairline**: `MoveNote` (`src/components/MoveNote.tsx`; CSS `.move-note`, `App.css:631-671`): no border, radius, background or shadow; a 1px `--border` rule above; title 16/600, text 14 muted. The "Main line" badge stays as the one chip style.
- **The replies as one ruled row with share bars**: `ReplyChips` (`src/components/ReplyChips.tsx`; CSS `App.css:474-570`): one row of text cells (reply SAN, its share, "→ your move" under it), vertical 1px hairlines between cells, a thin share bar under each cell (width by share; the hovered or focused cell's bar and text in the accent), no boxes. The SAN never truncates: hide the share figure first when a cell is narrow, or let the row wrap to two lines; never "3…". The end of a line ("End of line" + Practise this line + Play on, `ReplyChips.tsx:27-41`): text on the page, the dashed box goes, Practise this line stays the one filled button.
- **Tree nodes as bare mini boards**: `PositionNode` (`src/components/PositionNode.tsx`; CSS `.position-node`, `App.css:852-935`): no card border or shadow; the mini board with its `--radius-mini` and the label under it. Prototype first: take `npm run shots` of the tree at 1440×900 (default and after Expand) with bare nodes; if the labels float loose, keep a hairline under the board (record which in the As built). The focus states (`data-focus`: your line, its replies, faded) and `data-hovered` must still read without a border (e.g. weight and opacity, or the accent on the label).
- **Bare step icons**: `.step-buttons` (`App.css:1098-1177`): icons with no boxes; the primary (next) icon in the accent; disabled ones muted; 32px hit areas.
- **Material as "+2 ♞"**: `MaterialRow` (`src/components/MaterialRow.tsx`): no row box, no side name, no "—"; the lead then the captured pieces ("+2" then the piece icons), and nothing when level. The opponent's row stays on top and yours at the bottom (the board faces your side); keep `data-testid="material-{side}"` and `data-score`. On tree nodes the material chip (`.material-chip`, `PositionNode.tsx:42-46`) stays.

## Acceptance criteria

- [ ] Playwright (`e2e/app.spec.ts` or a new `e2e/explore-sizes.spec.ts`) at 1440×900: the layout is as today (tree | board with replies and note | moves panel), board 620px.
- [ ] Playwright at 1440×780, 1366×650 and 1280×600: the board is at least 430px at 1366×650 (and as large as the height allows at the others); every reply cell's SAN is shown in full (`scrollWidth <= clientWidth`, no ellipsis); the note is fully inside the viewport.
- [ ] Playwright at 1000×800: the tree is behind a "Tree" toggle; opening it shows the tree fitted (its nodes in view); closing it returns focus.
- [ ] Playwright at 390×844: Explore renders in one column with the board at least 300px wide, no sideways scroll, no error boundary shown; stepping through moves works.
- [ ] Playwright: a forced render error (e.g. a `page.route` that serves a broken tree JSON chunk vs a 404 chunk) shows the render fallback for one and "Couldn't load this opening." for the other.
- [ ] Playwright (1440): no bordered or shadowed box in the board column or the moves panel (the note, the replies, the step icons, the material rows have `border-style: none` or `border-width: 0` apart from the hairlines and `box-shadow: none`); tree nodes have no box-shadow.
- [ ] Existing Explore tests green (`e2e/app.spec.ts`: reply chips, hover arrows, note title, step buttons, material).
- [ ] `npm run shots` BEFORE/AFTER for `#/learn/italian` and `#/learn/sicilian` at all four sizes; `npm run lint && npm test && npm run build && E2E_PORT=5305 npm run e2e` green.

## Files likely touched

`src/components/ExplorePanel.tsx`, `src/components/MoveNote.tsx`, `src/components/ReplyChips.tsx`, `src/components/PositionNode.tsx`, `src/components/MaterialRow.tsx`, `src/components/StepIcon.tsx`, `src/components/TreeCanvas.tsx`, `src/components/ErrorBoundary.tsx`, `src/data/registry.ts`, `src/App.tsx`, `src/App.css`, `e2e/app.spec.ts`, `e2e/explore-sizes.spec.ts` (new).

## As built

(to fill in)
