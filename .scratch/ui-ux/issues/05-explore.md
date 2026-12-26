# 05: Explore: holds at every size, card-less

Status: done (merged into master at 9773af5)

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

Branch `feat/ui-ux-05` (merged with `feat/ui-ux` after ticket 06). Shots: BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/05/before/`, AFTER `.../built/05/after/` (`italian`, `italian-node`, `italian-drawer`, `italian-expanded`, `italian-end`, `sicilian` at 1440×900, 1440×780, 1366×650, 1280×600, 1180×800, 1000×800, 820×1180, 760×900, 390×844; script `.../built/05/shots.mjs`, reduced motion).

### Errors (2.2)

- `src/loadFailure.ts`: `LoadFailure`, code or data that didn't arrive. `OpeningLoadError extends LoadFailure` (`src/data/registry.ts`, with `openingId` and the import's error as `cause`): `load()` wraps a rejected import in it; an id that isn't available stays a plain `Error` (nothing was fetched). Root's gallery `lazy()` wraps its chunk failure in a `LoadFailure` too, so `gallery.spec`'s failed-chunk test still shows `load-error`.
- `ErrorBoundary`: `getDerivedStateFromError(error)` records `'load'` for a `LoadFailure` (`LoadError`, "Couldn't load this opening.", Retry reloads) and `'render'` for anything else: `RenderError` ("Something went wrong on this page." with a Reload text button and a Home link to `#/`, `role="alert"`, `data-testid="render-error"`, on the page with the tokens, no card). An explicit `fallback` (the landing's `null`) still wins for both.

### Laptops (2.1: the lever is height)

- `useMediaQuery(query)` (`src/components/useMediaQuery.ts`, `useSyncExternalStore`). `SHORT_WINDOW = '(max-height: 820px) and (min-width: 761px)'` (`ExplorePanel`): the one `MoveNote` renders in the moves panel under the opening block (`study-note note-side`), else under the replies (`study-note note-below`). 1440×900 keeps it under the board.
- `--board-size: max(240px, min(620px, var(--board-h), var(--board-w)))` (`App.css :root`); the terms are swapped per layout: a short window's `--board-h` drops the note's 12 + 104px; `--options-h` is 48px (two lines and the bar); `--study-bar-space` takes the Tree toggle's row on tablets. Boards: 1440×900 620 (unchanged), 1440×780 616, 1366×650 486 (was 370), 1280×600 436, 1000×800 596 (was ≈ 296 with clipped chips).
- In the panel the note's title is 14px with the Main line badge under it; the note shrinks and scrolls before the move list drops below three rows (`.moves-panel .move-rows { min-height: 104px }`), which happens only on very short windows (1440×520, the existing auto-scroll test). The material rows there are 32px (were 48).

### Tablets, ≤ 1180px (2.2)

- `TREE_AS_DRAWER = '(max-width: 1180px)'` in `App`: the `aside.tree-panel` (`id="opening-tree"`, `aria-label`) carries `data-drawer="open" | "closed"`; `TreeToggle` (`src/components/TreeToggle.tsx`: a small tree icon and "Tree", `aria-expanded`, `aria-controls`) sits in a 28px `.study-bar` row above the board, at the eval bar's edge. The grid is `minmax(0, 1fr) var(--side-w)`; the board column is an inline-size container (`--board-w: 100cqw − eval − gap`, so a desktop scrollbar can't push it sideways) and `isolation: isolate` (the board's arrows, z-index 20, stay under the drawer).
- The drawer: fixed from the left under the header, `min(560px, 100vw − 48px)`, `--shadow-pop` (it floats), slides in by `@starting-style` when motion is allowed. Closed it is `display: none` (React Flow puts `visibility: visible` inline on its nodes, so a hidden-but-laid-out drawer still showed them); React Flow measures it again when it opens and `applyFocus` refits on the new size, and opening also bumps `focus.seq`. Its "container has no size" warning (error 004, dev only) is silenced only while the tree is a drawer (`quietWhileClosed`).
- Closing: Escape and the drawer's × (`tree-close`, in the tree header, only in a drawer) give focus back to the toggle; a pointer-down outside closes it without moving focus. Opening moves focus to ×. A pick inside keeps it open (refitted to the pick).

### Phones, ≤ 760px (2.2)

- One column scrolling inside `main`: the Tree row, the board with its eval bar (`--board-h: 620px`, width only: 322px at 390), the replies, the note, then the moves panel (material, opening, step icons, moves, material) at full width with a hairline above; no sideways scroll at 390. The drawer covers the whole screen, over the header (whose height varies there).

### Card-less (6.3)

- **Replies** (`ReplyChips`, `.reply-option*`): one row of text cells split by 1px `--border` hairlines (none before the first; its text starts at the eval bar's edge): the reply 13/600 with its share 11 muted beside it, `→ {your move}` under them, a 2px bar whose width is the share (`--border-strong`; the hovered or focused cell's text and bar in the accent). The reply never truncates: the head is one 16px line that wraps the share onto a hidden second line when the cell is narrow (the bar still shows it); each cell is at least its reply wide (`min-width: min-content`), and the row wraps when they don't fit; your move gives way first (`width: 0; min-width: 100%`, ellipsis). No lift. End of line: "End of line" in muted text, Practise this line the one filled button, Play on a `text-button`; the dashed box is gone.
- **Note**: the `.move-note` base is now text under a 1px `--border` rule (no border box, radius, fill or shadow), 14 muted text; Explore's `.study-note` title is 16/600. The merge folded the landing's card-less override (ticket 06) into the same base: `.move-note.engine-note` keeps only its indent and top padding.
- **Tree nodes** (`.position-node`): bare mini boards with the label under them, no card, no shadow, no lift. Prototyped at 1440×900, default and after Expand: the labels sit close enough to their boards, so **no hairline under the board**. The selected node's board and the hovered reply's board get a 2px accent outline (offset 2px) and their move turns accent; replies 0.75, the rest 0.35 (as before); a node under the pointer turns its move accent. The `+N` toggle chip and the material chip stay.
- **Step icons**: bare 32px hit areas; the next icon in the accent; disabled ones `--border-strong`; hover turns an icon accent. No lift.
- **Material** (`MaterialRow`): `+N` (success, 600, tabular) then the captured pieces, empty when level, always rendered so the panel doesn't jump; no side name, no "—", **no side mark** (the board faces you and the captured pieces' colour says whose they are). `data-testid="material-{side}"` and `data-score` kept. The bot game's rows (`GamePanel`) take the same form.

### Tests

- `e2e/explore-sizes.spec.ts` (new, 8 tests): the render fallback vs `LoadError` (a served module with no tree vs a 404 chunk); 1440×780, 1366×650, 1280×600 (board ≥ 430 at 1366×650 and as large as the height allows elsewhere, every reply's SAN whole in its cell at the root and at the five-reply node, the whole note on screen including the longest); 1440×900 as before; card-less at 1440 (no shadow, fill or multi-side border on the note, replies, step icons, material rows, tree nodes, also hovered, and the end of a line); 1000×800 (Tree toggle, the drawer fitted to the line, Escape and × return focus, a pick keeps it open, a click outside closes it); 390×844 (one column, board ≥ 300, no sideways scroll, stepping, the five-reply node, the full-screen drawer).
- `src/data/registry.test.ts`: a failed import rejects with an `OpeningLoadError` (id, cause); an unavailable id is no load error.
- Updated: `e2e/app.spec.ts` (material: no side names or "—", the lead first; the black-side study drops its side-name check; tree focus checks the ring on the hovered reply's mini board); `e2e/side-mark.spec.ts` (the material rows carry no mark).

### Two-way doors decided here

1. **The Tree toggle sits above the board**, not in the header: the header's centre is crowded at 721–1000px and ticket 03 owns it. It costs 40px of the board's height on tablets (1000×800: 596px).
2. **A pick in the drawer keeps it open** (refitted); the ticket names only Escape and a click outside.
3. **The short-window breakpoint is 820px tall** (1440×900 unchanged; 1440×780 and below move the note).
4. **No hairline under tree-node boards** (the prototype read fine without one).
5. **The hovered reply's ring is the selection's colour**, told apart by place (one is your node, the other its reply), as before.
6. **The material rows lose the side mark** ticket 01 gave them ("no side name").
7. **The share bar's width is the reply's share of games** (absolute, not relative to the top reply).
8. **The gallery's chunk failure stays "Couldn't load this opening."** (a `LoadFailure`): pre-existing wording; ticket 07 owns the gallery.
9. **The React Flow attribution stays visible** (see the owner question).
10. **A window widened past 1180px and narrowed again remembers whether the drawer was open** (no effect resets it).

### After the review (branch `fix/ui-ux-explore`)

Fixes of the review's explore-header-css findings (`review-results.json`), each with its test first. Shots: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/fix/explore/after/`.

- **The drawer closes when focus leaves it** (correctness-2): a `focusin` outside it closes it, the toggle included (the open drawer covers the toggle), without moving focus. Tab past its last stop, Shift+Tab into the header or a menu that opens in the header now closes it first.
- **The drawer never outlives Explore** (correctness-3): it is open only while Explore shows (`drawerOpen` needs `mode === 'explore'` and no bot game), and leaving Explore (the mode toggle, Practise this line, Play on) closes it, so its listeners go with it and it comes back closed. Door #10 (a resize past 1180px remembers it) still holds within Explore.
- **On a phone the open drawer is a modal dialog** (`role="dialog"`, `aria-modal`; the panel is a `div` with `role="complementary"` otherwise, since an `aside` may not be a dialog): it covers the header too.
- **Its header fits at 320–375px** (correctness-4): at ≤ 760px it takes the page gutter, the tools never shrink and sit at the end, the title ends in an ellipsis; at ≤ 420px the title is visually hidden (it still names the heading).
- **The × is focused by a ref** App passes to `TreeCanvas` (`closeRef`), not found by its test id.
- **Nodes are marked on the label, never a ring** (spec-1, plan rule 8): the selected node's move and the hovered reply's are in the accent with a 2px accent underline (the label clips sideways only, `overflow-x: clip`, so the underline shows); your line's moves are 600, every other node's 500 (with the opacity as before). Door #5 holds: the hovered reply is marked like the selection. `app.spec`'s tree focus test checks the label.
- **The moves panel sits on the page** (spec-2): no fill of its own (nor its loading twin), only its hairline.
- **The zoom stepper is bare** (standards-9): − and + as 32px icons with the level in muted text, no box; the tree header's text and icon buttons no longer lift on hover.
- **The step icons are 32px wide** (spec-3): no gap between the seven (about 33.6px each).
- **Tokens**: `--study-bar-h` (the Tree toggle's 28px row) and `--header-tools-h` (the two-row header's 36px controls).
- e2e: `explore-sizes.spec.ts` gains the drawer's focus, Explore-only and 320/360/375px tests (with axe on the dialog's own rules), the node marks, the moves panel and zoom stepper in the card-less test and the step icons' width.
- Seen, not changed: axe finds a serious colour-contrast on a dimmed node's "+N" chip (the node's 0.75 opacity over the chip's muted text) in the open phone drawer; it predates this branch's fixes and is the tree's focus dimming, not the drawer.

### Checks

From the worktree: `npm run lint`, `npm test` (3003 passed), `npm run build`; `E2E_PORT=5305 CI=1 npx playwright test e2e/explore-sizes.spec.ts e2e/side-mark.spec.ts e2e/a11y.spec.ts e2e/landing.spec.ts e2e/header.spec.ts e2e/gallery.spec.ts e2e/bots.spec.ts` after the merge, and before it the same set plus `e2e/app.spec.ts`, `e2e/games-book.spec.ts` and `e2e/chapters.spec.ts`. In the first full `app.spec` run under load, four timing tests failed (route view transition, zoom control, branch replay cancel, progress streak) and passed when run again alone.

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
