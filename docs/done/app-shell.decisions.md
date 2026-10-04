# Decisions: app-shell

## The app is "Chess Tree": live-demo landing, always-dark theme, one-screen two-column study layout, material indicators (David, 2026-10-03)
**Why:** The board is what you study, the landing shows the product working, and dark is David's preference; see spec §2 for each choice's reason.
**Date:** 2026-10-03

## Hash routing with a `useSyncExternalStore` hook, no router library
**Why:** Works on any static host; `?seed=` stays in `location.search`, so Practice e2e determinism is unchanged (`/?seed=42#/italian`).
**Date:** 2026-10-03

## A1: the `hashchange` listener scrolls to the top before notifying React
**Why:** §4.1 puts `scrollTo(0, 0)` in the subscribe listener; a route change is a new page, and the landing is taller than the study app.
**Date:** 2026-10-03

## A1: `brand-link` sits inside `.app-title`, before the h1
**Why:** §4.1 says "before the h1"; keeping it in the title group keeps the header's flex layout (title left, switchers right) unchanged until the A2 restyle.
**Date:** 2026-10-03

## A1: minimal `Landing` (brand, `nav-start`, `cta-start`) with scoped `.landing .btn-primary` styles
**Why:** The spec allows a minimal landing until A4; `.btn-primary` becomes global in A2, so the landing's button styles stay scoped to `.landing` until then. `App.css` still loads on the landing because `Root` imports `App` statically.
**Date:** 2026-10-03

## A2: `.drill-header .btn-primary` keeps a 1px accent border
**Why:** The global `.btn-primary` has no border, but `.drill-header button` (higher specificity) gives its neighbour `drill-next` a 1px border; an accent-coloured 1px border keeps Restart the same height as Next line in that row.
**Date:** 2026-10-03

## A2: "Not the line" / "Illegal move" get a `drill-status-wrong` class
**Why:** §4.2 colours that status `--danger`, but the only status classes were `drill-status-<status>`, and a wrong move leaves status `your-move`. The class is set on the same condition `statusText` uses.
**Date:** 2026-10-03

## A2: `section.study` stays on `--bg`; panels and cards are `--surface` / `--surface-2`
**Why:** The board reads best against the darkest backdrop, and the header, tree panel, note card and buttons then stand out as surfaces. The A3 `.info-panel` cells will use `--surface`.
**Date:** 2026-10-03

## A2: the toolbar's `rgba` box-shadow is deleted, and buttons hover to `--hover`
**Why:** §4.2 allows deleting it; on a dark surface the shadow was invisible anyway, and the `--border` outline already separates the buttons.
**Date:** 2026-10-03

## A3: `.info-controls` is a padded `--surface` card; the note card is the left cell itself
**Why:** §4.3 makes `MoveNote` the grid child and puts the controls in `div.info-controls`; giving the controls cell a `--surface` card (8px 10px padding, radius 6) matches §4.2's "info-panel cells use --surface" while the note keeps its `--surface-2` card with the accent bar.
**Date:** 2026-10-03

## A3: compact type inside the 156px strip
**Why:** The note (14px/1.4, 4px title gap) must fit the longest note without scrolling, and the controls cell must hold status + buttons + hint + line (Practice) or opening + stats + step row + moves (Explore); `drill-status` drops to 15px and `drill-line` / `line-moves` to 13px, with the move lists scrolling inside the cell.
**Date:** 2026-10-03

## A3: `--board-size` keeps the −84px width term
**Why:** The board is height-bound at 1440×900 (644px), so the material column (A5) never costs board size there; on narrower windows the term keeps the column on screen.
**Date:** 2026-10-03

## A4: one `lineView(moves, cursor)` helper feeds ExplorePanel and LandingDemo
**Why:** §4.4 says the demo uses "the same lookups as ExplorePanel" (fen, eval, highlight, note label and text); sharing the function keeps them identical instead of copying the cursor → view code.
**Date:** 2026-10-03

## A4: the demo's cursor starts at the last move via the `useState` initializer under reduced motion
**Why:** Test 21 records every note title from page start; setting it in an effect would render "Starting position" for one frame first.
**Date:** 2026-10-03

## A4: the landing `MoveNote` sits inside `.landing-demo` under the board, with a 96px min-height
**Why:** It belongs to the demo (one note on the page, matching page-wide selectors), and the min-height stops the hero from jumping as one- and two-line notes alternate.
**Date:** 2026-10-03

## A5: `materialDiff` counts net pieces in one pass over the placement field
**Why:** Per type, White's count minus Black's is all §4.5 needs (net captures and the point lead), so one signed tally per type replaces two separate counts; digits, `/` and kings are skipped.
**Date:** 2026-10-03

## A5: each material group is an icon grid (3 × 18px columns) followed by the `+N` lead
**Why:** §4.5 wraps icons at 3 per row inside the 56px column; a fixed 3-column grid does that without measuring, and the lead sits under its side's icons (top group = Black's side, bottom = White's).
**Date:** 2026-10-03

## Review fix: `.btn-large` is `.btn-primary.btn-large`, and the base padding lives on `.btn-primary`
**Why:** `a.btn-primary { padding }` (0,1,1) outranked `.btn-large` (0,1,0), so `cta-start` rendered at 6px 12px; two classes beat both.
**Date:** 2026-10-03

## Review fix: `--accent` is `#2563eb` (white text ≈ 5.2:1)
**Why:** `#3b82f6` with white text was ≈ 3.7:1, under WCAG AA for normal text. Selected-node outlines and on-path edges use `--accent-strong` (`#60a5fa`), so they stay bright; the darker accent only affects fills and the 2px on-path outline.
**Date:** 2026-10-03

## Review fix: material icons 22px, 2 per row; `+N` 13px
**Why:** 18px icons and 12px text were hard to read beside a 644px board; three 22px icons (66px) no longer fit the 56px column, so the grid wraps at 2. The spec's §4.5 wording is updated to match.
**Date:** 2026-10-03

## Review fix: ⏮ / ⏭ / ↻ get `aria-label`s ("First move", "Last move", "Replay branch")
**Why:** Symbol-only (or symbol-led) buttons need a spoken name; the visible text and test ids are unchanged.
**Date:** 2026-10-03

## Known gaps at close-out
- `lineView` (shared by the Explore and landing demo boards) has no Vitest coverage of its own; it's exercised through e2e tests 10, 16 and 19.
- `PracticePanel` still does its own note/label lookup instead of `lineView`. The duplication predates this feature.
- Study state (band, mode, selection, expansion) resets after a trip to the landing page, by design (§3).
- The bundle still triggers Vite's > 500 kB chunk warning.
**Date:** 2026-10-03
