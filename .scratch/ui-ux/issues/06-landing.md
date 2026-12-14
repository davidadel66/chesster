# 06: Landing: breakpoints, both sides, card-less

Status: ready-for-agent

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

- [ ] Vitest: `treeLayout.test.ts`: the layout's width and height equal the nodes' extent (no empty band below the last node); existing layout pins updated.
- [ ] Playwright at 390×844, 760×900 and 1100×800: no sideways scroll on `#/` after scrolling to the footer (the lazy chunk loaded); the hero title, "Start learning" and the hero board are in view at the top at 390.
- [ ] Playwright: the strip shows 5 White openings by default; pressing Black shows the 7 Black ones; each card links to its `#/learn/<id>`; "See all openings" goes to `#/openings/black` after Black.
- [ ] Playwright: no "at your rating" on the landing.
- [ ] Playwright (1440): the §01 section has a `--surface-2` background edge to edge; no `.opening-card`, `.lt-card`, `.board-card` has a border or box-shadow; the hero eyebrow has no border or background.
- [ ] `e2e/header.spec.ts` landing tests green, with the 390 overflow check tightened to the whole page.
- [ ] `npm run shots` BEFORE/AFTER for `#/` at all four sizes (top and full page); `npm run lint && npm test && npm run build && E2E_PORT=5306 npm run e2e` green.

## Files likely touched

`src/components/Landing.tsx`, `src/landing/StoryBelowFold.tsx`, `src/landing/OpeningsStrip.tsx`, `src/landing/BranchTree.tsx`, `src/landing/treeLayout.ts` (+ test), `src/landing/HeroBoard.tsx`, `src/landing/EngineShowcase.tsx`, `src/landing/PracticeDemo.tsx`, `src/App.css`, `e2e/header.spec.ts`, `e2e/app.spec.ts` (landing tests), a new `e2e/landing.spec.ts` if cleaner.

## As built

(to fill in)
