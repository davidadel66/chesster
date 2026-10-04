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
