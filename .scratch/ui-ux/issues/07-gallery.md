# 07: Gallery: phones, card-less stats, a quicker stage

Status: done (merged into master at 9773af5)

Blocked by: 01 (tokens, the one segmented control, the number roles)

Size: L

E2E port: 5307 (`E2E_PORT=5307 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (stories 12, 14; Solution 2).
- Plan item 2.4 with its verifier correction ("Drag to look around" would be untrue: the stage reads only `pointermove`/`pointerleave`, `src/gallery/stage/Stage.ts:179-180`, and a touch drag pans the page; hide the hint under `(hover: none)` / `(pointer: coarse)`; the 1100×800 fifth card and CTA part is unverified: check it). Plan item 6.4 and the per-screen row "Gallery" (a 2×2 grid split by a hairline cross; readiness as one line with its bar; Study as the one filled button). Plan item 7.3: about 250 ms a ply, a better knight, reply cards spread apart; decisions #12: a better **procedural** knight, no downloaded model.
- chrome-walk G1–G4.
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/gallery-white-s-1.png` (390: the stats crushed to one word a line), `gallery-white-d-1.png`, `gallery-white-d-3.png`, `gallery-black-d-1.png` (overlapping cards), `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/crop-gallery-pieces.png` (slab knights); `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cards/shots/gallery.png`; `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/cardless/shots/gallery-after.png`. `research.json` sweep 4, sweep 11, cards 16, cardless 4. Measured: about 6–8 s per screen.

## What to build

### Phones (2.4)

- `.gallery` is `height: 100vh; overflow: hidden` (`App.css:4627-4632`) with the stage and the stats side by side (`minmax(0, 2fr) minmax(0, 1fr)`, `App.css:4685`); there is no phone rule.
- **≤ 760px**: the page scrolls (`height: auto`, or `100svh` for the stage only); the stage on top at about 56svh, full width; the stats under it in one column (`.g-stats`, `App.css:4804-4812`: paddings to `--space-4`); the title at the phone H1 size (34) so it isn't clipped; the dots, arrows and the White/Black toggle stay reachable. ←/→ and the dots still step openings; the wheel step (`src/gallery/Gallery.tsx`) must not trap the page's own scroll on touch.
- **The cursor hint** ("Move your cursor to look around", `src/gallery/stage/GalleryStage3D.tsx:124`): hidden under `@media (hover: none), (pointer: coarse)`. No "Drag to look around".
- **1100×800**: check that the fifth reply card and the CTA are in view; fix if not (record the finding either way).

### Card-less stats (6.4)

`GalleryStats` (`src/gallery/GalleryStats.tsx`):

- The four stats (`.g-grid` / `.g-cell`, `:57-66`): a 2×2 grid split by a hairline cross (a 1px `--border` rule between the columns and between the rows), no cell boxes; values in the headline number role (decisions #8: serif), captions in the meta style.
- Readiness (`.g-mastery`, `:67-79`): one line, "Ready 42" or "Not started", with its bar under it; no box. Drop the caption line ("of 100: your moves, punishes and games", "You haven’t practised it"): minimal text.
- The CTA (`.g-cta`, `:80-82`) stays the one filled button on the screen.
- The W/D/L bar and trunk stay; the blurb (`.g-blurb`) stays one short paragraph.

### The stage (7.3, decisions #12)

- **About 250 ms a ply**: `src/gallery/stage/timeline.ts:15-27`: `MOVE_MS` 600 → about 200 and `MOVE_GAP_MS` 160 → about 50 (250 a ply); shorten `FIRST_MOVE_MS` (700) and `CARD_DELAY_MS` (700) so the cards fan in within about 1 s of the last ply. The knight's hop and the capture shrink (`Stage.ts:297-335`) scale with `MOVE_MS`. Update `src/gallery/stage/timeline.test.ts` (it pins "each ply = move 600 + wait 160 = 760") and `src/gallery/timeline.test.ts` if it reads them; `e2e/gallery.spec.ts` drives `data-phase` from `stageTimeline`, so it follows.
- **A better procedural knight**: `src/gallery/stage/pieces3d.ts:85-97` extrudes a flat `KNIGHT_HEAD` profile (`:28-…`) on a short lathe base: a slab. Build a recognisable horse head from three's own geometry: a finer head-and-neck profile (muzzle, jaw, ears, mane) extruded with a deeper bevel, tapered or built from two or three offset extrusions (neck, head, mane) so it reads from the camera's angle, on the same base as the other pieces. No downloaded model, no loader. It still faces the opponent (`:122`). Check it at the stage's camera (`layout.ts:25`) for both sides.
- **Reply cards that don't overlap**: `cardWorldPos` (`src/gallery/stage/layout.ts:49-52`) spaces cards 3.05 world units apart for a 2.75-wide card (`CARD_SIZE`, `:18`); with the camera's azimuth and perspective neighbours overlap on screen. Spread them (a wider arc, more spacing, or a second row for 5) so their projected rectangles keep a gap of at least a few pixels at 1440×900 and 1100×800, for 1–5 branches and both sides. A Vitest test projects each card's corners with the stage's `CAMERA` (three's `PerspectiveCamera` and `Vector3.project` run in node without WebGL) and asserts no two projected rects intersect.
- Colours stay in `src/gallery/stage/colors.ts` (the one exception file).

## Acceptance criteria

- [ ] Vitest: `timeline.test.ts` pins the new timings (a ply is about 250 ms; cards land within about 1 s of the last ply); a new layout test: no two projected reply cards overlap for n = 1…5, White and Black.
- [ ] Playwright at 390×844: `#/openings` and `#/openings/black` have no sideways scroll; the title is fully visible; the stats read one value per cell (no one-word-a-line wrapping); the CTA is reachable by scrolling; the cursor hint is not shown with `hasTouch`/coarse pointer emulation.
- [ ] Playwright at 1100×800: the fifth reply card (an opening with five branches) and the CTA are in view once the stage is done.
- [ ] Playwright (1440): the stat cells and the readiness block have no border, background or box-shadow; the CTA is the only filled button.
- [ ] `e2e/gallery.spec.ts` green with the new timeline (G1 stage timeline follows `stageTimeline`).
- [ ] By eye in `npm run shots` (stage unmasked for this ticket's own check): the knight reads as a knight from both sides.
- [ ] `npm run shots` BEFORE/AFTER for both gallery routes at all four sizes; `npm run lint && npm test && npm run build && E2E_PORT=5307 npm run e2e` green.

## Files likely touched

`src/gallery/Gallery.tsx`, `src/gallery/GalleryStats.tsx`, `src/gallery/stage/GalleryStage3D.tsx`, `src/gallery/stage/timeline.ts` (+ test), `src/gallery/stage/layout.ts` (+ test), `src/gallery/stage/pieces3d.ts`, `src/gallery/stage/Stage.ts`, `src/App.css`, `e2e/gallery.spec.ts`.

## As built

Branch `feat/ui-ux-07`, merged with `feat/ui-ux` at tickets 02, 03 and 05 (clean). Shots in `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/07/`: `before/` and `after/` from `shots.mjs` (both routes at 1440×900, 1366×650, 1100×800 and 390×844 with touch, plus a full page at 390; the WebGL stage unmasked and settled; `knight-*` are 2× crops of the board; `before/cards-*` every opening at 1440 and 1100; `after/` adds 820×800), and `shots-before/` / `shots-after/` from `npm run shots` (the two gallery screens at the four sizes, stage masked; before = ticket 01's after, the gallery being unchanged since).

### The stage (7.3, decisions #12)

- **Timeline** (`src/gallery/stage/timeline.ts`): a ply is 250 ms (`MOVE_MS` 200, `MOVE_GAP_MS` 50); `FIRST_MOVE_MS` 500; `BRANCH_GAP_MS` 80, `BRANCH_STAGGER_MS` 70, `RING_MS` 200, `TUBE_DELAY_MS` 60, `TUBE_MS` 320, `CARD_DELAY_MS` 280, `CARD_MS` 300. The last of five cards lands 990 ms after the last ply lands. Italian (5 plies, 4 replies) is done at 2.62 s (was 6.33 s), the Scotch (7 plies, 4 replies) at 3.12 s (was 7.85 s), the London (3 plies, 5 replies) at 2.19 s. The drop-in is quicker too (`DROP_STAGGER_MS` 14 → 8, `DROP_MS` 380 → 320, done at 568 ms) so the first move at 500 ms starts after the second rank has landed. `timeline.test.ts` pins every number by hand, plus "a ply is 250 ms" and "the last card lands within 1 s of the last ply".
- The move arcs are lower for a 200 ms slide (`Stage.ts`): knight 1.2 → 0.9, other pieces 0.55 → 0.4, the castling rook 0.8 → 0.6. The capture shrink already ran on `MOVE_MS`.
- **Cards that never overlap** (`src/gallery/stage/layout.ts`): `cardWorldPos` puts the cards in a row square to the still camera (along its level right, 3.1 apart, the ends curling 0.2·u² towards it and dropping 0.15 a step), centred a little left of the old middle so the row sits over the board on screen. New `stageFov(aspect)`: the camera's vertical field is `CAMERA.fov` (34°) at the framed aspect (`FRAMED_ASPECT` 1.14, the 1440 stage) and wider, and widens on a narrower canvas so the horizontal field stays the same; `Stage.resize` sets it. That is what keeps five cards (and the board) across at 1100×800 and on a phone; the scene is smaller there. `layout.test.ts` projects each card's corners (over its bob) with three's own `PerspectiveCamera` at the canvas sizes of 1440×900 (959×836), 1366×650 (910×586), 1100×800 (732×736) and 390×844 (390×473): for n = 2…5, White and Black, no two cards come within 4 px, and for n = 1…5 every card lies inside the canvas. Gaps now: 18–22 px at 1440, 14–17 at 1100, 7–9 on a phone (they were −3.5 to 18 at 1440). The old "no card covers the board" and "left to right" tests still pass.
- **1100×800 finding** (the verifier's unverified part): before, the fifth card ran past the canvas (projected 616–753 px in a 733 px canvas: `sweep/shots/gallery-black-m-1.png`), and the CTA was in view for the Italian but cut for the King's Pawn Game (its title on two lines: 87 % of the CTA in view, measured by the new e2e on the old CSS). After: the row spans 83–680 px of 732 and the CTA is fully in view on both routes' five-reply screens (e2e).
- **The knight** (`src/gallery/stage/pieces3d.ts`, `knight()`): a head and neck in side profile (crest, poll, forehead, nose, mouth, chin, jaw, throat, chest) drawn with Bézier curves and extruded 0.2 wide with a 0.07 round bevel, then carved by a width function (narrow at the muzzle and the poll, a little fuller at the cheeks and the neck base), smoothed with three's `toCreasedNormals` (from `three/addons/utils/BufferGeometryUtils.js`, inside the three package and the gallery chunk); a mane in soft locks along the crest (its own thin extrusion) and two cone ears leaning forward; on the same lathe base as before with a slightly shaped collar. Every part of the knight now turns to face the opponent (`PieceKit.make`; before only the head turned). Checked by eye at the stage's camera for both sides (`after/knight-gallery-white.png`, `after/knight-gallery-black.png`): your own knights show the mane and ears from behind, the opponent's show the face; the old ones were slabs (`before/knight-*`).

### Card-less stats (6.4)

- `GalleryStats`: the four cells sit in a 2×2 grid split by a hairline cross. The cross is the grid's own `::before` / `::after` in a 1px middle column and row (`grid-template-columns: 1fr 1px 1fr`, rows `auto 1px auto`, the cells placed by `nth-child`), so the cells have no border, fill or shadow (the acceptance test reads their computed style). Values stay in the headline number role (serif 34, decisions #8), captions 13 muted.
- Readiness is one line, "Ready N" (success colour) over its 6px bar, or "Not started" with no bar (never a wall of 0 %); the caption line ("of 100: …", "You haven’t practised it") is gone.
- The ← / → are bare icon buttons (no border, no fill; `--hover` tint on hover), so the Study CTA is the only filled button. The current pager dot keeps its accent pill: a 6px mark, not an action (the test leaves `.g-dot` out).
- The stats column is `max(340px, 33.333%)` (480 at 1440, as before; at 820 it keeps 340 instead of 273), with 32px side padding up to 1100px; in a window up to 720px tall (≥ 761px wide) its gaps and top padding drop a step, so at 1366×650 the CTA sits in view with room under it (it was below the fold before).

### Phones (2.4)

- At ≤ 760px `.gallery` is `height: auto; min-height: 100svh` and scrolls; the body is one column: the stage on top, full width, `50svh` (min 320px), a hairline under it; the stats under it with 16px side padding. The title takes the phone H1 (34, from ticket 01's type role). The header (ticket 03's) keeps the toggle, the dots and the arrows in view.
- The wheel: at ≤ 760px (`STACKED` in `Gallery.tsx`, read with `matchMedia` in the handler) the wheel is the page's and never steps; ←/→, the dots and the arrows still step. A touch scroll sends no wheel events, so nothing traps it.
- The 2D fallback (no WebGL) on a phone puts its board and reply list in the stage's flow (they were absolutely placed for a tall stage).
- The cursor hint is `display: none` under `@media (hover: none), (pointer: coarse)`; no "Drag to look around".

### Tests

- Vitest: `src/gallery/stage/timeline.test.ts` (new numbers), `src/gallery/stage/layout.test.ts` (`stageFov`, projected cards apart and in view at four sizes).
- Playwright, new `e2e/gallery-layout.spec.ts`: 390×844 with `hasTouch` + `isMobile` on both routes (no sideways scroll, stage full width over the stats, title whole, one value a cell and at most two caption lines, blurb ≥ 300px, CTA fully in view after scrolling the page, hint hidden), the header controls in view with tap stepping, a narrow mouse window's wheel scrolling the page, 1100×800 on each side's first five-reply opening (the fifth card inside the real canvas by the stage's camera, the CTA in view, screenshots to `test-results/gallery-1100-*.png`), 1440 card-less (no box on the cells, readiness or arrows; no caption; one accent-filled action) and a practised opening's "Ready N" line over its bar.
- `e2e/gallery.spec.ts`: G1 and B2 remount the first stage while the clock is paused (`restartFirstStage`: → then ←) before probing ply marks, because the first mount falls somewhere in `openGalleryWithClock`'s 500 ms window, wider than a 250 ms ply; the `stageClock` comment says so. Everything else follows `stageTimeline`.

### Calls made (two-way doors)

1. The quicker drop-in (not in the ticket), so the first ply starts at 500 ms after the pieces have landed.
2. One row square to the camera plus a field of view that widens on narrow canvases, not a second row for five cards: one rule for every count and size, and the cards stay in reply order left to right.
3. The phone stage at 50svh, not 56: the scene is width-bound there, and 56 left about 80px empty above and below it.
4. The hairline cross from grid pseudo-elements, not borders on the cells, so "no box on a cell" holds literally.
5. The arrows lost their border and fill (card-less rule 10: borders only on inputs; rule 7: one filled button).
6. A narrow window's wheel scrolls the page: the ticket asked only that touch scrolling not be trapped, but a mouse at ≤ 760px would otherwise never reach the stats.
7. The CTA stays anchored to the column's bottom at desktop sizes (design-v2), which leaves a gap under the readiness line at 1440×900.

### Seen, not changed

- On a phone the reply cards are about 58px wide and their text can't be read; the visually hidden reply list still carries them for screen readers (owner question).
- At 1100×800 and 820×800 a long CTA ("Study the King's Pawn Game as Black →") wraps to two lines in the narrower column.
- A full-page Playwright screenshot under `isMobile` showed the cursor hint once; `matchMedia('(hover: none)')` and the computed `display: none` say it is hidden on touch, and the e2e check is on the live page.

### Checks

From the worktree after the merge: `npm run lint` (clean), `npm test` (85 files, 3033 passed, 3 skipped), `npm run build` (ok), and `E2E_PORT=5307 CI=1 npx playwright test e2e/gallery.spec.ts e2e/gallery-layout.spec.ts e2e/header.spec.ts e2e/a11y.spec.ts` with the a11y run limited to the two gallery screens (60 passed), plus `e2e/app.spec.ts --grep "nav-openings|view transition|gallery"` (8 passed).

## Comments

- 2026-12-14: merged into master at 9773af5 (merge of `feat/ui-ux`, at David's request); closed.
