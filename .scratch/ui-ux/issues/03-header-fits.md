# 03: The header fits, and every tab has a title

Status: done (merged into master at 2a03eaa)

Blocked by: 01 (tokens)

Size: S

E2E port: 5303 (`E2E_PORT=5303 npm run e2e`)

## Spec

- `.scratch/ui-ux/spec.md` (story 9).
- Plan items 1.2 and 1.10 with the verifier's corrections (1.2: set `--header-h` in the new media query; drop the claim that this makes room for the gear. 1.10: the study title from an effect in App keyed on the opening and mode, the other pages' from an effect in Root, never during render).
- Evidence: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/sweep/shots/header-740-practice.png`, `header-820-practice.png`, `header-900-practice.png`, `header-740-gallery.png`, `header-820-gallery.png` (all in `.../sweep/shots/`); `research.json` sweep 4, cardless 12. Measured on master: on the study page Progress overlaps the opening's name at 740 and My Games overlaps it at 740, 820 and 900; on the gallery My Games overlaps White/Black at 740 and 820; "My Games" wraps to two lines (34px) from 740 to 1000.

## What to build

### The header between 721 and 1000px (1.2)

- `SiteHeader` (`src/components/SiteHeader.tsx`) is a three-column grid, `1fr auto 1fr`, 64px high (`App.css:374-389`); at ≤720px it wraps as flex (`App.css:2336-2369`); at ≤420px its gaps tighten (`:2372-2381`). Nothing handles 721–1000.
- `.nav-link` (`App.css:2316-2320`): `white-space: nowrap`, at every width.
- A new `@media (min-width: 721px) and (max-width: 1000px)`: the brand and links and the end slot on the first row, the centre slot (the opening's name and side chip, the gallery's White/Black) on a second row, centred; the opening's name (`.app-header h1`, `App.css:410-414`) ends in an ellipsis rather than overlapping.
- The two-row header is taller than `--header-h` (64px), and `--board-size`, `--drill-board-size` and `--practice-board-size` (`App.css:89-108`) and the gallery all subtract it. Set `--header-h` to the two-row height inside the same media query, for the pages whose centre slot has content (the study app and the gallery). Pages with an empty centre slot (`.header-centre:empty`) keep one row and don't read `--header-h` for layout; check that holds (landing, Progress, My Games, Profile, not-found).
- Keep "one geometry on every page" (`e2e/header.spec.ts` compares the brand's and links' boxes across pages at 1440 and 390): the first row's geometry is the same on every page at each width.

### Tab titles (1.10)

- No title is set today (`index.html:7` is the only one: "chesster").
- `Root` (`src/Root.tsx`), in an effect keyed on the route: "chesster" on the landing; "Openings · chesster" (both gallery routes); "Progress · chesster"; "My Games · chesster"; "Profile · chesster"; "Not found · chesster".
- `App` (`src/App.tsx`), in an effect keyed on `config.name`, `mode` and whether a bot game is on: "Italian Game · Explore · chesster", "Italian Game · Practice · chesster", "Italian Game · Bot game · chesster". Explore/Practice is App state (`ModeToggle` calls `setMode`), not a route, so Root can't produce it. Root must not overwrite it while the study route is shown (skip the learn route in Root's effect).
- Never set the title during render.

## Acceptance criteria

- [ ] Playwright (`e2e/header.spec.ts`) at 740, 820 and 900px wide, on the study page (Explore and Practice, `#/learn/italian` and `?mode=practice`), both gallery routes, Progress, My Games and Profile: no two of the header's items overlap (brand, each link, the h1, the side chip, the account chip, the end slot's controls); every item lies inside the viewport; each nav link is one line high.
- [ ] Playwright at 820px: the Explore and Practice boards fit under the header without the page scrolling (`--header-h` follows the two rows).
- [ ] The existing 1440 and 390 geometry tests and the 390 fit test still pass.
- [ ] Playwright: `document.title` on each route as listed; switching Explore → Practice → Explore in the study app changes it; starting and leaving a bot game changes it.
- [ ] `npm run shots` BEFORE/AFTER at 1100×800 (and 820 by hand); `npm run lint && npm test && npm run build && E2E_PORT=5303 npm run e2e` green.

## Files likely touched

`src/App.css`, `src/Root.tsx`, `src/App.tsx`, `src/components/SiteHeader.tsx` (only if a class is needed), `e2e/header.spec.ts`.

## As built

Branch `feat/ui-ux-03`. Shots: `/private/tmp/claude-501/s/352680249200/scratchpad/ui-ux/built/03/` (`before/` and `after/`: each screen at 740, 820, 900, 1000 and 1100 × 800, and `header/` the header alone; `probe/` the headers with a streak showing; `wide/` 1440 and 390, pixel-identical to ticket 01's AFTER except the Profile sign-in board's animation frame). The 1100×800 shots are pixel-identical before and after, so `npm run shots` was not rerun whole.

### Tab titles (1.10)

- `src/title.ts` (pure, `src/title.test.ts`): `pageTitle(route)` gives "chesster" (landing), "Openings · chesster" (both gallery routes), "Progress · chesster", "My Games · chesster", "Profile · chesster", "Not found · chesster" (a learn route whose id isn't in `AVAILABLE`), and null for an available study route. `studyTitle(name, view)` gives "Italian Game · Explore · chesster", "… · Practice · …", "… · Bot game · …".
- `Root` sets `document.title` in an effect keyed on `pageTitle(route)` and skips null, so it never overwrites the study app's (a child's effect runs before its parent's in one commit). `App` sets it in an effect keyed on `config.name` and its view (`'game'` while a bot game is on, else `mode`).
- While an opening's data loads (the Suspense fallback), the tab keeps the previous page's title for that moment. Two-way door: a fallback that titled itself would be one more component for a flash.

### The header between 721 and 1099px (1.2)

- `.nav-link` is `white-space: nowrap` at every width, and `.header-start` lost its `min-width: 0`, so the links' grid column is never narrower than the links (at ≥ 1100 the centre shifts right a few pixels rather than overlapping when space is short; at 1440 nothing moves).
- `@media (min-width: 721px) and (max-width: 1099px)` (`src/App.css`, after `.nav-link`): the header grid is `minmax(0, 1fr) auto` with `height: auto`; its first row is `--header-row-h` (the new 64px token `--header-h` now reads) less the 1px border, as at every other width. First row: the brand and links at its start, the end slot at its end, the same on every page. On a page with a centre (`.header-centre:not(:empty)`, the study app and the gallery), `.header-end` becomes `display: contents`: the account chip stays at the first row's end, the centre takes the second row's start (the h1 ends in an ellipsis if it must) and the page's own controls (`.header-tools`) its end. The second row is 36px for the controls plus 16px under them (`grid-auto-rows`, items top-aligned with `min-height: 36px`). A page with an empty centre has no second row: its header is 64px.
- `SiteHeader` wraps the `end` slot in `<div className="header-tools">` (`display: contents` outside that range, so ≤ 720 and ≥ 1100 lay out exactly as before).
- In that range `:root` sets `--header-h` to 64 + 36 + 16 = 116px for every page, so `--board-size`, `--drill-board-size` and `--practice-board-size` subtract both rows on the study pages. One-row pages don't read it: their header is `height: auto`, the gallery's body is the flex remainder, and the Profile sign-in's `min-height` (the one other reader) now reads `--header-row-h` (its header is always one row). A first version set `--header-h` per page with `:root:has(.header-centre:not(:empty))`; Explore's zoom test failed with it in four runs out of four at a moderate load while the base passed, so it was dropped (the zoom test later failed on the base too under heavy load, so the link is not proven; the plain `:root` value needs no `:has()` either way).
- Any later rule that sizes a one-row page by `--header-h` must use `--header-row-h` instead (or it is 52px off between 721 and 1099px).
- e2e (`e2e/header.spec.ts`): at 740, 820, 900 and 1050 with today's goal met (the streak chip showing, the widest end slot) on Explore, Practice (Italian, and the Scandinavian as Black: the longest name), both gallery routes, the landing, Progress, My Games and Profile: no two items overlap (brand, links, h1, side chip, gallery toggle, account chip, each end control), each lies inside the header's side padding, and each link and the account chip is one line (`Range.getClientRects`). At 820×800 the Explore board and Practice's Hint/Skip lie under the header and inside the screen, and the page doesn't scroll (red with two rows and the old 64px `--header-h`: the foot ended at 831). The 1440 and 390 geometry test also runs at 820.

### Calls made (two-way doors)

1. **The page's controls go to the second row too, and the centre sits at its start, not centred.** The ticket put the end slot on the first row and the centre alone on the second, centred. Measured with a streak: the first row then needs 709px on the study page and 751px on the Black gallery, against 676px inside the gutters at 740 (it fits at 820 by 5px). So the second row holds the centre (start) and the page's own controls (end); the first row is the brand, the links and the account chip, identical on every page at a width. At 740 the widest second row (Scandinavian Defense + as Black | streak + Explore/Practice) uses 556 of 676px.
2. **The range ends at 1099px, not 1000.** With the three-column grid, the Scandinavian with a streak needs about 1070px; at 1050 the end slot ran 19px into the right gutter. 1100 is also the app's other breakpoint (Practice's side panels, `useWide`). The 1050 test fails with a 1000px bound.
3. **Second row 36px + 16px under it (header 116px).** The brand sits 18px from the top, the second row 18px under it and 16px above the border; 12px under it looked cramped, 48px rows centred left 7px.

### Seen, not changed

- Practice below 1100px: its own header (name, chapter picker, dots, Lines/Punish) is taller than the 156px `--drill-board-size` allows, so `.practice-foot`'s box ends 18px under the screen at 820×800 (its buttons are inside); at 740 (the dots wrap to a third row) the line strip and buttons are cut at the bottom, before and after this ticket alike. Tickets 02 and 19 own that foot and header.
- Merged with `feat/ui-ux` at tickets 02, 04, 05 and 06. Ticket 02's `--drill-board-size` subtracts `--header-h` as before (its `--drill-chrome-h` is the rest), and `practice-result.spec.ts` (one case at 1000×800, under two rows) passes. Its toast sits at `--header-h` + 12px: on a one-row page between 721 and 1099 that is 52px lower than needed, still clear of the header (toasts come from Practice, a two-row page, and last 4 s). Ticket 05's Explore reads `--header-h` in `--board-h` and in the tree drawer's `top`; both are study-page readers, so they get the two-row height between 721 and 1099 (`after-merge/explore-820x800.png`: the drawer's "Tree" toggle, the board and the replies fit under the two rows). `explore-sizes.spec.ts` passes with it.
- e2e under load: with five ticket worktrees running suites at once (load average 30–50), timing tests fail on the base and on this branch alike: `bots.spec.ts` (Explore's branch replay doesn't reach `end-of-line` within 5 s), `app.spec.ts` zoom control, `chapters.spec.ts` and a few context teardowns. They pass or fail from run to run: alternating base and branch runs of `bots.spec.ts` + the zoom test (8 tests each) failed 4 and 1 on the base, 0 and 1 on the branch; the rest of `app.spec.ts` (101 tests), `chapters.spec.ts` alone and every spec of the header's screens (header, profile, a11y, landing, gallery, side-mark: 105) pass.
- On the two-row header the Tab order (the DOM's, unchanged) goes links → the centre's controls (the gallery's White/Black, second row) → the account chip (first row) → the page's controls (second row). Moving the chip before the centre would need explicit placement at every width; left as is.


### After the review (branch `fix/ui-ux-explore`)

- **The study route has a title of its own** (spec-7): `pageTitle` names the opening ("Scotch Game · chesster") for an available learn route instead of null, and Root sets it in a layout effect, which runs before App's passive one in the commit that shows both, so App's "… · Explore · chesster" still wins. A load error, a render error and the loading shell now carry the opening's name instead of the previous page's title (`explore-sizes.spec.ts`' error test checks both, and the way in from Progress).
- The second row's 36px is a token, `--header-tools-h` (its four readers), beside `--header-row-h`.
- `isAvailable` moved to `src/openings.ts` (review pages-standards-14), shared by Root and `title.ts`; `e2e/loading.spec.ts` also checks the title under the loading shell (from Progress, the study chunk held) and beside a failed load (from My Games).

## Comments

- 2026-12-14: merged into master at 2a03eaa (merge of `feat/ui-ux`, at David's request); closed.
