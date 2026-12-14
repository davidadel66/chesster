# 06: Landing: breakpoints, both sides, card-less

Status: done (merged into master at 2a03eaa)

Blocked by: 01 (tokens: the landing's display sizes 52/68, spacing 96; the one segmented control; the one chip)

Size: L

E2E port: 5306 (`E2E_PORT=5306 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (stories 12–13; Solution 2).
- Plan item 2.3 (holds), 1.9 with its verifier correction resolved by decisions #5 (the strip gets the White/Black toggle; this supersedes black-side spec story 42 and black-openings spec story 27; drop "at your rating"; centre the tree in `treeLayout`), 6.6 and the plan's per-screen row "Landing" (§01 as a full-width tinted band; boards shown alone; openings as a museum-label strip; plain eyebrow).
- chrome-walk L1–L4.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/landing-s-full.png` (390), `landing-m-full.png` (760), `landing-d-full.png` (in `.../sweep/shots/`); `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/shots/landing.png` (14 cards and 14 pills); `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/landing-part0.png` … `landing-part3.png`. `research.json` sweep 1, sweep 13, cards 15, cards 28, cardless 5. Measured: scrollWidth 931 at 390px.

## What to build

### Breakpoints (2.3)

The landing CSS has no width breakpoints (`App.css:3997-4624`): sections pad 96px 120px (`.story-section`, `:4004-4008`; hero `:4010-4018`), the hero is `1fr 1fr`, §02/§03 are `1fr 560px` / `520px 1fr` (`:4410`, `:4414`), the hero board is 560px wide (`:4104`), §03's visual 520px (`:4484`), the strip five columns of 200px boards (`OpeningsStrip.tsx:7`, `.opening-cards` `:4536-4541`), the footer pads 32px 120px (`:4599`).

- **≤ 1100px**: side paddings to `--space-7` (32px); the hero and §02/§03 keep two columns with fluid visuals (the boards scale with their column: size `HeroBoard`, `EngineShowcase` and `PracticeDemo` from their container, e.g. with `useWidth` from `src/components/useWidth.ts`, as `ProfileSignIn.tsx:195-196` does).
- **≤ 760px**: one column everywhere (text, then its visual); paddings `--space-4` (16px); section gaps `--space-8`/`--space-7`; display titles at the phone sizes (H1 34, H2 28; the hero title from 68 to about 44); the §01 tree scales to the width (it is laid out at a fixed 880×560 by `layoutLandingTree`, `src/landing/treeLayout.ts:35-36`: scale its box with a CSS transform or lay it out from the available width; its labels stay legible, at least 11px on screen); the strip becomes a horizontal row that scrolls inside itself, or two columns.
- No sideways page scroll at 390, 760 or 1100 (`document.documentElement.scrollWidth <= clientWidth`). Update the comment and loosened check in `e2e/header.spec.ts:172-200` ("The landing's sections below the nav are not laid out for phones yet"): the whole landing must now pass the overflow check at 390.

### Both sides and the copy (1.9, decisions #5)

- **The strip gets a White/Black toggle** (the one segmented control from ticket 01) above it, left of nothing else: White shows the available White openings (5), Black the available Black ones (7). `OpeningsStrip` (`src/landing/OpeningsStrip.tsx`) takes the side; `LIST` (`:8`, "the landing is White-only") becomes per side. Seven boards must fit: the strip's columns auto-fill (e.g. `repeat(auto-fill, minmax(150px, 1fr))`) or scroll in a row. "See all openings →" (`StoryBelowFold.tsx:99-101`) goes to `openingsHash(side)` (`src/route.ts:63`). The heading "Your openings, both sides." (`StoryBelowFold.tsx:93`) is now true; its line "One tree per opening, from games at every rating." stays.
- **"at your rating" goes**: `StoryBelowFold.tsx:40-41` ("Built from millions of games at your rating, so you learn the replies that show up on your board, ranked by how often they’re played."): drop "at your rating" (ADR 0008: one tree from every rating). Keep the rest true.
- **Centre the §01 tree**: `.tree-showcase` already centres; the offset comes from the tree's own layout width and its empty bottom. In `layoutLandingTree` (`treeLayout.ts:49-93`) compute the width and height from the nodes' actual extent (root, cards and pills) rather than the fixed `TREE_W`/`TREE_H`, so the box is tight and centres. Update `treeLayout.test.ts`.

### Card-less landing (6.6)

- **Plain eyebrow**: the hero's `.eyebrow-pill` ("Both sides · real games · engine-checked", `Landing.tsx:42`; CSS `App.css:4053`) becomes the eyebrow text style (11/600/0.08em uppercase, the accent on the landing only), no pill.
- **§01 as the page's one tinted band**: the `.story-branches` section gets `--surface-2` edge to edge (no border, no radius); the inset bordered panel around the tree (chrome-walk L2) goes. Inside, the tree's cards (`.lt-card`, `.lt-root`) lose their boxes and shadows (`--shadow-branch`, `--shadow-root`, `--shadow-hot` are retired by ticket 01): mini boards shown alone with their labels; the hot branch marked by the accent edge and label, not a ring. Replies (`.lt-pill`) as text labels on the curves, not pills.
- **Boards shown alone**: §02's `board-card engine-board` (`EngineShowcase.tsx:44`) and §03's `board-card practice-demo` (`PracticeDemo.tsx:34`) lose their white mats; each board keeps the one board frame (`--radius-board`, `--shadow-board`). §02's note (`MoveNote` with `engine-note`, `EngineShowcase.tsx:64`) follows ticket 05's note style if that has landed (text under a hairline), else drop its card styles here. The hero's floating "3.Bc4 Italian Game" card (`.hero-chip`, `HeroBoard.tsx:40-44`) becomes a plain caption or the one chip style.
- **The openings as a museum-label strip**: each opening a mini board alone, then the name (16/600), the trunk's moves (13 muted) and "{reach} of games" (12 muted) as text under it; no card border, background or shadow (`.opening-card`, `App.css:4543-4552`); hover underlines the name.
- **The landing's one button stays "Start learning"** (`e2e/header.spec.ts:103-119` checks every button-styled link on the landing reads "Start learning"; the toggle's buttons are `<button>`s, not links).

## Acceptance criteria

- [x] Vitest: `treeLayout.test.ts`: the layout's width and height equal the nodes' extent (no empty band below the last node); existing layout pins updated.
- [x] Playwright at 390×844, 760×900 and 1100×800: no sideways scroll on `#/` after scrolling to the footer (the lazy chunk loaded); the hero title, "Start learning" and the hero board are in view at the top at 390.
- [x] Playwright: the strip shows 5 White openings by default; pressing Black shows the 7 Black ones; each card links to its `#/learn/<id>`; "See all openings" goes to `#/openings/black` after Black.
- [x] Playwright: no "at your rating" on the landing.
- [x] Playwright (1440): the §01 section has a `--surface-2` background edge to edge; no `.opening-card`, `.lt-card`, `.board-card` has a border or box-shadow; the hero eyebrow has no border or background.
- [x] `e2e/header.spec.ts` landing tests green, with the 390 overflow check tightened to the whole page.
- [ ] `npm run shots` BEFORE/AFTER for `#/` at all four sizes (top and full page); `npm run lint && npm test && npm run build && E2E_PORT=5306 npm run e2e` green.

## Files likely touched

`src/components/Landing.tsx`, `src/landing/StoryBelowFold.tsx`, `src/landing/OpeningsStrip.tsx`, `src/landing/BranchTree.tsx`, `src/landing/treeLayout.ts` (+ test), `src/landing/HeroBoard.tsx`, `src/landing/EngineShowcase.tsx`, `src/landing/PracticeDemo.tsx`, `src/App.css`, `e2e/header.spec.ts`, `e2e/app.spec.ts` (landing tests), a new `e2e/landing.spec.ts` if cleaner.

## As built

Branch `feat/ui-ux-06`. Before/after shots of `#/` (`npm run shots`, top and full page at 1440×900, 1366×650, 1100×800, 390×844): BEFORE `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/06/before/`, AFTER `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/06/after/` (both with the hero board masked, as the script does). The same screens unmasked, plus 900×800 and 760×900, the Black strip at each size and the §01 tree close up at 1440 and 390: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/06/after-unmasked/`. The scripts that took them: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/06/scripts/`. `scrollWidth` at 390 was 977 (931 in the sweep); it is 390 now, and equal to the viewport at 1440, 1366, 1100, 900 and 760.

### Breakpoints (2.3)

- `src/App.css`, the landing block (`/* ---- Landing … ui-ux 06 … */`): the grids are `minmax(0, …)` so nothing forces a width. **≤ 1100px**: sections and the footer pad `--space-7` at the sides; the hero title steps to 52 and the section titles to 44; §02/§03 are two equal columns with a `--space-8` gap. **≤ 760px**: one column everywhere (text, then its visual), sections pad `--space-8` / `--space-4`, the hero pads `--space-6` on top with no min-height, the hero title is 44 and the section titles 28 (the H2's phone size), the section gaps `--space-7`. **≤ 480px**: the strip's boards are a fixed 136px (it always scrolls there).
- The boards size to their column: `HeroBoard` reads its column with `useWidth` and draws the tilted board at `(width − 20) / 1.37`, 200 to 420 (1.37 is the tilted board's drawn width over its side, measured: 574px for 420), with the stage `0.95 ×` that tall and the shadow blob `4/3 ×` that wide (inline; Profile's sign-in board keeps the CSS defaults). `PracticeDemo` draws its `AnimatedBoard` at `min(520, column width)`. `EngineShowcase` was already fluid (react-chessboard in a `width: 100%` wrapper); `.engine-visual` caps at 560 so one column at 760 doesn't draw a 728px board.
- §03 now reads text first in the DOM (heading before its picture for screen readers and the one-column order); side by side, grid placement puts the board on the left as before.
- `e2e/header.spec.ts`: the 390 test scrolls the landing to its footer and checks the whole page for sideways overflow (the comment about phones is gone).

### The §01 tree: tight, centred, a phone geometry

- `src/landing/treeLayout.ts`: `layoutLandingTree(branches, geometry = WIDE_TREE)` returns `{ width, height, trunk: { x, y }, nodes, edges }`. Width and height are the drawing's extent (nodes and the trunk's line, moved so the topmost sits at 0), so `.tree-showcase` centres it with no empty band. The root is centred on the first and last cards' middles (it was fixed at the old 560 canvas's middle). A card's pitch is `cardPitch`, or more when two neighbouring reply groups would come closer than `groupGap` (12, twice the gap inside a group), so five and five replies never collide.
- Two geometries (`TreeGeometry`): **`WIDE_TREE`** root board 220, cards 200×76 (a 76 board, 12 gap, 112 of labels) 100 apart, replies 104×20 26 apart, the trunk's line above the root; the Italian is 652×400. **`NARROW_TREE`** root board 72, cards 152×56 80 apart, replies 94×16 20 apart, the trunk's line above the whole tree; the Italian is 374×340.
- `BranchTree` (`src/landing/BranchTree.tsx`) measures its frame (`useWidth`): the wide layout where it fits, else the narrow one scaled by `min(1, width / layout.width)` (0.957 at 390, so the 12px labels are 11.5px on screen; `data-geometry` says which). It is always mounted and its box always holds the layout's size; the drawing mounts when the section is revealed (`active`), so the old `min-height: 672px` reservation is gone.
- `treeLayout.test.ts`: the structure checks run on both geometries, on the Italian and on a worked example (2, 3, 2, 5 replies) whose every number is pinned by hand (wide 652×400, root at (0, 78), cards at x 308 tops 0/100/200/300, replies at x 548; narrow 374×340, …), plus "the canvas is tight on all four sides", "the root is centred", "the narrow tree keeps 12px labels at 11px or more in 358px", and full reply groups (5 and 5) on edge inputs.

### Both sides and the copy (1.9, decisions #5)

- `OpeningsStrip` takes `side`; `SideToggle` (same file) is the one segmented control (`.button-group`, `role="group"`, `aria-pressed`; test ids `landing-side`, `landing-side-white|black`). The side lives in `StoryBelowFold`'s state, White on every visit. White shows the 5 available White openings, Black the 7 Black ones, in catalogue order; each mini board faces its side (`orientation={o.learner}`). "See all openings →" goes to `openingsHash(side)`.
- §01's line: "Built from millions of real games, so you learn the replies that show up on your board, ranked by how often they’re played." The strip's heading and line are unchanged (now true).

### Card-less (6.6)

- The hero eyebrow is the `.eyebrow` text (11/600/0.08em uppercase, accent on the landing). `.eyebrow-pill` is gone from the chip rule and the CSS.
- §01 is the page's one tinted band: `.story-branches` has `--surface-2` edge to edge, no border; the section after it drops its hairline. `.tree-showcase` has no border, radius, fill or padding.
- Tree nodes have no boxes: the root and each card's mini board stand alone (radius-mini, no shadow); a card's labels sit beside its board; the most played card is marked by its accent edge (the thicker accent curve), its accent labels and accent share bar; the share bar's track is `--border` (it must show on the band). Replies are text (`.lt-reply`, 13/500; the hot one accent 600) 8px past the curve's end. On the narrow tree the labels are 13 and 12. `.lt-pill` is gone; the layout's node kind is `'reply'` and the test id `landing-tree-reply` (was `landing-tree-pill`).
- §02 and §03 lose their white mats (`.board-card` is gone from the markup and the CSS); both boards keep the one board frame (`--radius-board`, `--shadow-board`; the engine board's `box-shadow: none` override is gone). §02's note is text under a hairline, done here on `.move-note.engine-note` (border 0 with a 1px `--border` top, no radius, fill or shadow) since ticket 05's note style hasn't landed; once it does, the override is redundant and can go.
- The hero's floating "3.Bc4 Italian Game" card is a plain caption under the board (`.hero-caption`: the move accent 600, the name muted 13); `.hero-chip` is gone.
- The openings strip: each opening is a link holding its mini board alone, then the name (Inter 16/600; dropped from the serif list), the trunk (13 muted) and "{reach} of games" (12 muted); no border, fill or shadow; hover underlines the name; the card lift on hover is gone from the "Lift and press" block. The row is a grid of up to 156px columns shrinking to 120, centred; past that it scrolls inside itself (scroll-snap, a 4px inset so a focused card's ring isn't clipped), never the page; on phones it runs to the screen's edges.
- "Start learning" stays the landing's one button (the switch's buttons are `<button>`s).

### Tests

- New `e2e/landing.spec.ts` (reduced motion: layout, not motion): no sideways scroll at 390×844, 760×900 and 1100×800 down to the footer, White and Black strips; at 390 the title and "Start learning" fully in view and the hero board 90% in view; at 390 the tree uses the narrow geometry, fits the width and its smallest label is ≥ 11px on screen; the strip's 5 White, then 7 Black openings, each to `#/learn/<id>`, See all to `#/openings` then `#/openings/black` (the gallery opens on Black); no "at your rating"; at 1440 the §01 band is `--surface-2` from the left edge to the right with no border or radius, and no `.opening-card`, `.lt-card`, `.lt-root`, `.lt-reply`, `.engine-board`, `.practice-demo` has a border, shadow or fill, no `.board-card` or `.hero-chip` exists, both boards keep their frame, the note has only its top hairline, the eyebrow has no fill or border. All eight failed against the unchanged code (run in a throwaway worktree) and pass now.
- `e2e/app.spec.ts`: the landing story's §01 copy, `landing-tree-reply`, and the card size (200×76, `WIDE_TREE`); the reduced-motion landing test's reply count; the light-theme landing test checks the page under the cards (the cards have no surface now) and the first card's name in dark ink.

### Two-way doors decided here

1. **The side isn't remembered**: the strip opens on White each visit (local state, not the URL or the progress record). A learner's last side could pick it later.
2. **Phones get their own tree geometry** rather than a scaled-down wide tree (0.54 at 390 would make 13px labels 7px): a small root board, smaller cards, the trunk's line on top.
3. **The strip is one row that scrolls in place** when it can't fit at 120px boards (never two columns): all openings stay in one line, the same at every width. At 1440 the White boards are 156px and the Black ones about 151px (seven must fit one row).
4. **Section titles at 28 on phones** (the H2 role's phone size, as the ticket says) and 44 at 1100 or less; the hero 52 / 44.
5. **§03's DOM order is text first**; on two columns CSS places the board left as before.
6. **The hero caption is plain text** under the board, not the chip.
7. **The engine note's hairline style is local** to `.engine-note` until ticket 05's `.move-note` lands.

### Checks (from the worktree)

`npm run lint` (clean), `npm test` (82 files, 3001 passed, 3 skipped), `npm run build` (ok; the existing chunk-size warning). With `E2E_PORT=5306 CI=1`: `e2e/landing.spec.ts` (8/8), `e2e/header.spec.ts` + `e2e/a11y.spec.ts` + the landing tests of `e2e/app.spec.ts` (`-g "landing|navigation: nav-openings"`, 11/11), `e2e/a11y.spec.ts` + `e2e/profile.spec.ts` (43/43; Profile shares `.hero-visual`), `e2e/gallery.spec.ts -g "G11|brand|landing"` (2/2). After merging `feat/ui-ux` (ticket 04's status line only): lint, unit tests and build again. The whole e2e suite was not run here (other tickets run theirs at the same time); the last criterion's shots are done, its full `npm run e2e` is left for the integration branch.

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
