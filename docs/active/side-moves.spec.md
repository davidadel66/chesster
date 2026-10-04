# Spec: side-moves

Restructure the study layout, as David asked on 2026-10-03:
1. **Move list to the right of the board,** as numbered rows (`1. e4 e5`), lichess-style.
2. **The "Why" note goes under the board,** full board width.
3. **The opening name and stats get a proper home:** the top of the new right-side panel, wrapping in full instead of being cut off with an ellipsis.

The material indicators move into that panel too: Black's at the top and White's at the bottom, as lichess does. The board grows from 644 to about 700px.

This is a lightweight spec with no reviewer pass. Status: [ ] = not started, [x] = done.

## Context

Read `CLAUDE.md` and `docs/done/app-shell.spec.md` §4.3–§4.5 (the current layout) first. Current state:
- `section.study` is a flex column: `StudyBoard` (`.board-area`, which is the eval bar + `.board-wrapper` + an absolutely positioned `MaterialColumn`), then `.info-panel`, a 2-cell grid of `MoveNote` and `.info-controls`.
- The sizes are `--header-h: 56px`, `--info-h: 156px`, and `--board-size` 644px at 1440×900.
- Conventions: plain CSS tokens in `App.css`, only one react-chessboard per page, and Playwright for UI.

## Design

**Sizes** (on `:root`):
- Replace `--info-h` with `--note-h: 100px`, and add `--side-w: 260px`.
- `--board-size: min(calc(100vh - var(--header-h) - 32px - 12px - var(--note-h)), calc(100vw - 380px - 48px - 36px - 16px - var(--side-w)), 840px)`. At 1440×900 that's min(700, 700, 840) = **700px**.

**`section.study`:** `display: grid; grid-template-columns: auto var(--side-w); column-gap: 16px; row-gap: 12px; justify-content: center; align-content: start; padding: 16px 24px`. Both panels return fragments in this order:

| Grid cell | Content |
|---|---|
| Row 1, col 1 | `StudyBoard` (`.board-area` = eval bar + board) |
| Row 1, col 2 | `<aside className="moves-panel">`, height `var(--board-size)` |
| Row 2, col 1 | `MoveNote` with class `note-below`, width `calc(var(--board-size) + 36px)`, height `var(--note-h)`, `overflow-y: auto` |
| Row 2, col 2 | empty |

**`StudyBoard`** no longer renders the material column. Delete `MaterialColumn`'s absolute positioning.

**New `MaterialRow`** (`src/components/MaterialRow.tsx`, props `{ fen: string; side: 'white' | 'black' }`): renders `<div data-testid={\`material-${side}\`} data-score={…}>`.
- It's the same icons and `+N` logic as `MaterialColumn` today, laid out in a single row: `material-icon` 20px, then `+N` 13px bold.
- The row is 24px tall even when empty.
- Reuse `materialDiff`. Delete `MaterialColumn` if nothing else uses it.

**`.moves-panel`** is `display: flex; flex-direction: column; gap: 8px`, with `--surface` background, a `--border` border, radius 8px and padding 10px. Top to bottom:

- **Explore:**
  1. `MaterialRow side="black"`
  2. `.opening-block`:
     - `panel-opening`: 13px bold, **wraps** (no ellipsis), `title` removed.
     - `.panel-stats`: 12px `--muted`, same text as today.
  3. The step row. Buttons are icon-only to fit 260px:
     - `step-start` `⏮` (`aria-label="First move"`)
     - `step-prev` `◀` (`aria-label="Previous move"`)
     - `step-next` `▶` (`aria-label="Next move"`)
     - `step-end` `⏭` (`aria-label="Last move"`)
     - `replay-branch` `↻` (`aria-label="Replay branch"`, `title="Replay branch"`)
     - Each is 34×30px with a 4px gap.
  4. `<ol data-testid="line-moves" className="move-rows">`, which fills the remaining space (`flex: 1; min-height: 0; overflow-y: auto`). See the row layout below.
  5. `MaterialRow side="white"`
- **Practice:**
  1. `MaterialRow side="black"`
  2. `.drill-header` (status row, then the `drill-restart` / `drill-next` buttons row), unchanged
  3. `drill-hint`, when shown
  4. `<ol data-testid="drill-line" className="move-rows" data-line={formatLine(sanLine(drill.moves))}>` with the same rows (non-interactive spans instead of buttons)
  5. `MaterialRow side="white"`

**Move rows:**
- Row *k* (0-based) is `<li className="move-row">` holding three parts:
  - `<span className="move-no">{k+1}.</span>`
  - the White move cell, line index `2k`
  - the Black move cell, line index `2k+1`; empty if absent
- A move cell is `<button data-testid="line-move" aria-label={moveLabel(i, san)} aria-current=…>{san}</button>` in Explore, or `<span data-testid="drill-move">{san}</span>` in Practice.
- The grid is `2.2em 1fr 1fr` at 14px, with the current cell on an `--accent` fill and `--on-accent` text.
- The existing auto-scroll effect (`scrollIntoView({ block: 'nearest' })`) still targets the `aria-current` cell.

**Landing demo:** `LandingDemo` renders `MaterialRow side="black"` above its `StudyBoard` and `MaterialRow side="white"` below it, then `MoveNote`.

**Removed:** `.info-panel`, `.info-controls`, `MaterialColumn` and `--info-h`. The §4.2 colour rule still holds (no literals outside `:root`).

**Out of scope:**
- Openings tab and other openings (next feature).
- Changes to the tree panel, header, data or behaviour.
- Mobile.

## Tests

A test-writer updates the existing e2e tests to match; nothing else may be weakened. Changes:

- **Test 9:**
  - `.board-wrapper` width ≥ 680.
  - `.moves-panel` left ≥ the board's right edge, with its top equal to the board's top ±2 and its height equal to the board's ±2.
  - `.note-below` top ≥ the board's bottom, with its left and width equal to `.board-area`'s ±2.
- **Tests 2, 10, 13, 14 and 19:** wherever they read a `line-move`'s *text* as `moveLabel(i, san)`, read its `aria-label` instead. `aria-current` and index semantics are unchanged.
- **Tests 4, 11 and 20:** where they compare `drill-line` text to `formatLine(...)`, compare its `data-line` attribute instead. The "empty after Restart" check becomes `data-line === ''`.
  - Test 11: `drill-restart` is inside `.moves-panel` and its bottom is ≤ 900.
  - The test-12 note-stability check targets `.note-below`.
- **Tests 19 and 20 (fits one screen):**
  - Every `.info-panel` check moves to `.moves-panel` and `.note-below`.
  - The step buttons are in one row inside `.moves-panel`.
  - The longest note doesn't scroll in `.note-below`.
  - The 17-move list overflows `line-moves` and the current cell stays in view.
  - `scrollHeight ≤ innerHeight + 1` and board ≥ 680.
- **Test 22 + the extra material test:** the `material` column assertions become `material-black` being inside `.moves-panel` at its top, and `material-white` being inside it at its bottom. `data-score` and `material-icon` counts are as before. On the landing page, `material-black` is above the demo board and `material-white` below it.
- **New test 23:** `panel-opening` for the node `f8c5.c2c3`, or the longest opening name in the default band, shows its full text: `scrollWidth ≤ clientWidth`, no `text-overflow: ellipsis`, and `textContent` equals `${eco} ${name}`. It also lies inside `.moves-panel` above the step row.

## Stages

- [x] **M1:** the test-writer updates the tests (red where the layout changes). The executor implements. Gate: `npm test`, lint, build, colour grep, `npm run e2e` (all green). Read `explore.png` and `practice.png`.
- [ ] **M2:** quick code-review and close-out.
