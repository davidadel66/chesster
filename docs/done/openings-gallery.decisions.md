# Decisions: openings-gallery

## G1: natural width/height are the bounding box of every node, the root included
**Why:** §4.4's scale formula needs a natural size, and the root (244 tall) can be taller than the level-1 stack: a single branch's stack is 190, so its natural height is 244. The tree is then scaled and its bounding box centred in the stage, which leaves ≥ 20px on each side.
**Date:** 2026-10-04

## G1: the root's vertical centring and its edge start use the 244 box, not the 220 board
**Why:** §4.4 centres the root node, and a node is its `(x, y, w, h)` box; edges start at the parent's right-middle (`y + h/2`) like every other edge. G2's `g-board3d` flatten target still uses `root.boardSize`, per §4.6.
**Date:** 2026-10-04

## G1: `parentIndex` is null for the root and for level-1 nodes; level 2 gets its parent's index in `branches`
**Why:** §4.4 leaves level 1's value open; a level-1 node's parent is always the root, so null keeps "no index to look up" consistent with the root.
**Date:** 2026-10-04

## G1: edge `from`/`to` are node keys; an edge's own key is `${from}->${to}`
**Why:** The spec only needs edge keys to be unique (they're React keys), and each node has one parent, so the pair is unique.
**Date:** 2026-10-04

## G1: `nodes` is ordered root, then level-1 cards in `branches` order, then pills grouped by parent in children order
**Why:** G2 renders levels separately and e2e reads level-1 labels "in order"; keeping each level contiguous and in data order makes that a plain filter.
**Date:** 2026-10-04

## G1: edge paths round coordinates to 2 decimals; `flattenAt` is `INTRO_MS + n·(MOVE_MS + MOVE_GAP_MS)`
**Why:** Rounding keeps the SVG `d` strings short (well inside the tests' ±0.5). The `flattenAt` form equals §4.3's `moveStarts[last] + MOVE_MS + MOVE_GAP_MS` for any trunk and stays defined for an empty one.
**Date:** 2026-10-04

## G2: edges use `pathLength={1}`, so `stroke-dasharray: 1` is the whole curve
**Why:** §4.6 wants `stroke-dasharray = length`; normalising the length to 1 gets the same draw-on effect with no `getTotalLength()` measurement, and one CSS keyframe (offset 1 → 0) serves every edge.
**Date:** 2026-10-04

## G2: pills appear as their edge ends, like level-1 cards (delay = parent index × STAGGER_MS + DRAW_MS)
**Why:** §4.6 gives pills "the same enter animation and its parent's stagger"; the level-2 edges start at that stagger and draw over DRAW_MS, so a pill popping in before its edge reaches it would look wrong. The longest delay plus the 300ms pop is 1380ms, inside BRANCH_MS + G8's 1500ms wait.
**Date:** 2026-10-04

## G2: text stays at its spec size (13px cards, 12px pills); row heights and padding scale with the layout (`--s`)
**Why:** At 1440×900 a five-branch tree scales to ~0.8, and scaling the text too would put pills under 10px. The box sizes still follow the layout exactly (G8 checks them), and the labels fit with room to spare.
**Date:** 2026-10-04

## G2: `.g-reduced` turns animations and transitions off with `!important`
**Why:** The board and piece transitions and the stagger delays are inline styles (driven by the timeline constants), and only `!important` beats inline styles.
**Date:** 2026-10-04

## G2: the wheel lock compares `event.timeStamp` instead of setting a timer
**Why:** No timer to clean up on unmount, and nothing that the e2e fake clock could freeze.
**Date:** 2026-10-04

## G2: the gallery's top bar reuses `.app-header` / `.app-title`; the root node is a transparent label row
**Why:** It's the same 56px bar as the study app, so the brand and switchers line up across routes. The root's board is the flattened `g-board3d`, so a card background on the root node would only frame it twice.
**Date:** 2026-10-04

## Review fix: a captured piece stays on its square for MOVE_MS (fading out at the end), then drops; `trackPieces` is unchanged
**Why:** Without this, the target square went empty the moment a capture started, so in the Scotch's exd4/Nxd4 the capturer glided onto nothing. `AnimatedBoard` keeps a `settled` played value: until a MOVE_MS timer catches it up, it renders the previous frame's pieces in their original order (so no DOM node moves and no transition restarts), with the captured one marked `ab-piece--captured` (under the capturer, opaque for 60%, then fading). `settled` starts at the mount value, so a reduced-motion board never shows a capture.
**Date:** 2026-10-04

## Review fix: the gallery route sits in the same ErrorBoundary as the learn route; Ctrl+wheel and modified arrow keys pass through
**Why:** A failed chunk load showed a blank page; it now gets the same LoadError/Retry. Chrome reports trackpad pinch as Ctrl+wheel, so preventing it would block zoom. Alt+← is the browser's Back.
**Date:** 2026-10-04

## Review fix: test 24b's title now says it reaches Queen's Gambit through the gallery's `gallery-cta` (coordinator-approved test edit)
**Why:** The body already navigated through the gallery after G2's test-writer pass; only the title still named the deleted `opening-link-queens-gambit`. Five regression tests were also appended to `e2e/gallery.spec.ts` (chunk-load error, empty-list arrows, Ctrl+wheel/modified keys, safe-centred stats, capture fade).
**Date:** 2026-10-04

## Known gaps at close-out
- Re-layout on window resize is fenced: the tree is measured once per mount, so resizing mid-view keeps the old fit until the next opening or band switch.
- The main `index` chunk is still about 533 kB (React Flow + react-chessboard + chess.js); the gallery is its own 33 kB chunk.
- The landing page still needs its redesign (David: "the landing design sucks").
**Date:** 2026-10-04
