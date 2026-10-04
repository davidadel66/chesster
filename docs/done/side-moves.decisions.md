# Decisions: side-moves

## M1: one `MoveRows` component renders the numbered rows for both panels
**Why:** Explore and Practice need the same `1. e4 e5` pairing and differ only in the cell (a button vs a span), so `MoveRows({ sans, renderMove })` returns the `<li className="move-row">`s and each panel keeps its own `<ol>` (testid, ref, `data-line`). A missing Black move renders nothing; the grid keeps the column.
**Date:** 2026-10-03

## M1: cells carry a `move-cell` class
**Why:** One styling hook for Explore's buttons and Practice's spans, instead of a `span:not(.move-no)` selector.
**Date:** 2026-10-03

## M1: `MoveNote` takes an optional `className`; only the study panels pass `note-below`
**Why:** The spec makes `MoveNote` itself the `.note-below` cell (test 19 checks `.note-below[data-testid="move-note"]`), but the landing demo's note keeps its own sizing, so the class is opt-in.
**Date:** 2026-10-03

## M1: `MaterialColumn.tsx` is renamed (git mv) to `MaterialRow.tsx`; `.material-row` clips overflow
**Why:** Nothing else used the column. `overflow: hidden` keeps an unusually long capture list from widening the 260px panel (test 19's no-sideways-scroll check).
**Date:** 2026-10-03

## M1: `.board-area` drops `position: relative`
**Why:** It only anchored the absolutely positioned material column.
**Date:** 2026-10-03

## M1: the landing demo is a flex column (gap 6px), with its material rows indented 36px
**Why:** The rows then line up with the board rather than the eval bar (28px bar + 8px gap); the note keeps 12px above it (6px gap + 6px margin).
**Date:** 2026-10-03

## M1: `drill-line`'s `data-line` reuses the panel's replayed line
**Why:** `formatLine(line.map((m) => m.san))` is the same string as `formatLine(sanLine(drill.moves))`, and `line` is already replayed (memoized) for the note.
**Date:** 2026-10-03

## Close-out
- The test 19 auto-scroll check shrinks the viewport to 1440×520, because the 700px-tall moves panel never overflows at 1440×900.
- The step buttons got `title` tooltips after the review.
**Date:** 2026-10-03
