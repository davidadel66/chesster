# 07: Gallery: phones, card-less stats, a quicker stage

Status: ready-for-agent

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

(to fill in)
