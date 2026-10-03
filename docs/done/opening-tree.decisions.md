# Decisions: opening-tree

## Only opponent (Black) moves branch; the learner gets one reply per position
**Why:** Teaches one repertoire; keeps the tree small.
**Date:** 2026-10-03

## Learner reply = the most-played move among those scoring ≥ 45% for White (fallback: most-played)
**Why:** "Most likely" is the product's premise, but amateur-popular traps (3…Nd4 4.Nxe5?, 23%) must not be taught.
**Date:** 2026-10-03

## Precompute data offline into `src/data/italian.tree.json` (committed)
**Why:** Explorer needs auth + 20 req/min; learners need no login, instant load.
**Date:** 2026-10-03

## Three bands, each its own tree: Under 1400 `[0,1000,1200]`, 1400–1800 `[1400,1600]`, 1800+ `[1800,2000,2200,2500]`; default 1400–1800
**Why:** Opponent choices differ by level; 3 bands keep fetch time tolerable.
**Date:** 2026-10-03

## Speeds `blitz,rapid,classical`
**Why:** Bullet is noisy; correspondence is engine-driven.
**Date:** 2026-10-03

## Tree root = the position after the trunk `1.e4 e5 2.Nf3 Nc6 3.Bc4`
**Why:** Earlier Black deviations aren't the Italian.
**Date:** 2026-10-03

## One canvas node = "opponent plays X → learner answers Y"
**Why:** Halves node count; reads like the lesson.
**Date:** 2026-10-03

## Pure tree, no transposition merging
**Why:** Simpler; transpositions are rare within 6 levels.
**Date:** 2026-10-03

## Pruning (tunable): keep child if share ≥ 5%, max 5 children; expand only if path share ≥ 5%, ≥ 300 games, depth < 6
**Why:** Targets roughly 15–150 nodes per band: a readable board, about 10 min of API time per band.
**Date:** 2026-10-03

## Custom tidy-tree layout (no dagre): x by depth, leaves stacked in DFS order, parents centered
**Why:** Guarantees "most popular line on top" and no overlaps; dagre's crossing minimization doesn't.
**Date:** 2026-10-03

## Practice picks opponent moves weighted by share; RNG seedable via `?seed=<int>`
**Why:** Real frequency is the point; seed makes e2e deterministic.
**Date:** 2026-10-03

## S1: package name `chess` (template default was `app`)
**Why:** The spec doesn't name the package; `app` was just the scratch dir name, so it takes the repo's name.
**Date:** 2026-10-03

## S1: `src/main.tsx` imports `./App` extensionless
**Why:** The template imported `./App.tsx`; §1.2 says `src/` uses extensionless relative imports.
**Date:** 2026-10-03

## S1: `tsc -b` with `tsconfig.tools.json` before `scripts/` and `e2e/` exist
**Why:** No workaround needed — `playwright.config.ts` exists, so the config always has at least one input and never hits "No inputs were found".
**Date:** 2026-10-03

## S2: `build-tree` creates `src/data/` before writing the JSON
**Why:** §4.5 only says "write `src/data/italian.tree.json`", but the directory doesn't exist until the first run; `mkdirSync(..., { recursive: true })` is the minimal fix.
**Date:** 2026-10-03

## S2: band summary counts leaves as nodes with `children.length === 0`, with literal plurals (`1 nodes, 1 leaves`)
**Why:** §4.3 doesn't define "leaves" or pluralization; the S2 tests pin this exact wording.
**Date:** 2026-10-03

## S2: per-move `ExplorerMove.opening` is ignored; names come only from position-level `opening`
**Why:** §4.3's inheritance rule (`nextPos ?? replyPos ?? parent`) never reads it, and the tests assert decoy per-move names never reach the tree.
**Date:** 2026-10-03

## S2: `band.nodes` is filled in DFS pre-order (root first, each child inserted before its subtree)
**Why:** Keeps the committed JSON readable top-down in the same order the canvas lays it out; key order isn't otherwise specified.
**Date:** 2026-10-03

## S2: explorer cache stores the full parsed 200 body (incl. `recentGames`/`topGames`), cast to `ExplorerPosition`
**Why:** §4.4 says write the parsed body; `buildBandTree` copies only the fields it needs, so the extras never reach the tree JSON.
**Date:** 2026-10-03

## S4/S6: `lineMoves` replays the stored UCIs with chess.js for `san`/`fen`, and looks ids up with `Object.hasOwn`
**Why:** One code path yields all three fields consistently, and `hasOwn` makes ids like `constructor` throw "unknown node" instead of resolving to a prototype member.
**Date:** 2026-10-03

## S6: drill treats "inside the trunk" as `moves.length < trunk.length` and assumes the trunk ends on a learner move
**Why:** §4.8 defines trunk handling that way; it holds for the White trunk `1.e4 e5 2.Nf3 Nc6 3.Bc4`. A trunk ending on an opponent move would need extra handling (out of scope: `learner` is fixed to White).
**Date:** 2026-10-03

## S6: `playOpponentMove` keeps the last-child fallback when no cumulative share exceeds `r`
**Why:** §4.8 requires it for float rounding; tests exercise it with an rng returning exactly 1.
**Date:** 2026-10-03

## S3: `src/data/italian.tree.d.json.ts` types the generated JSON as `OpeningTree`
**Why:** §4's `treeJson as OpeningTree` (used by both `tree.ts` and `italian.tree.test.ts`) fails `tsc -b`: TS infers each band's `nodes` as a distinct literal with optional `undefined` keys, not comparable to `Record<string, TreeNode>`. A `.d.json.ts` declaration (`allowArbitraryExtensions` is already on) keeps the spec's single cast and skips inferring a 145 KB literal type; `italian.tree.test.ts` checks the real shape at runtime.
**Date:** 2026-10-03

## S3: `TREE_PARAMS` unchanged
**Why:** The first real run produced 51 / 66 / 55 nodes (Under 1400 / 1400–1800 / 1800+), all within 15–150.
**Date:** 2026-10-03

## S4: `PositionNode` top line uses `plyBefore = ply - (learnerMove ? 2 : 1)` (not §4.9's `… - 1`)
**Why:** §4.9's formula is off by one: for 3…Bc5 4.c3 (`ply` 7) it gives `moveLabel(4, 'Bc5')` = `3.Bc5`. The opponent's move is played after `ply - 2` half-moves (or `ply - 1` without a learner reply), giving `3…Bc5`. No test pins the node text.
**Date:** 2026-10-03

## S4: `ModeToggle` lands in S4, not S5
**Why:** e2e test 1 ("loads"), which belongs to S4, asserts `mode-explore` / `mode-practice` `aria-pressed`, so S4 can't go green without it. S5 keeps `ExplorePanel` and the Practice placeholder.
**Date:** 2026-10-03

## S4: Playwright project uses `{ browserName: 'chromium' }` instead of `devices['Desktop Chrome']`
**Why:** The S1 config spread `devices['Desktop Chrome']` into the project `use`, whose 1280×720 viewport silently overrode the spec's top-level 1440×900.
**Date:** 2026-10-03

## S4: initial `fitView` (root + root.children, padding 0.2) is NOT readable on the real data — flagged, not changed
**Why:** With the tidy-tree layout the root's children span the full tree height (≈5.7k–8.6k px), so the fit zoom is ≈0.07–0.10 and nodes render ≈15–23 px tall (screenshots confirm). §4.9 pins the exact `fitViewOptions`, and e2e test 2 relies on `root.children[0]` being in view, so this needs a product call (e.g. fit root + first child, or a zoom floor) rather than an executor change.
**Date:** 2026-10-03

## S6: Practice click-to-move is wired to `onSquareClick` only (not also `onPieceClick`)
**Why:** In react-chessboard 5.12.1 the piece `<div>` (with `onClick → onPieceClick`) is rendered inside the square `<div>` (with `onClick → onSquareClick`), so one click on a piece fires both. Routing both to one handler, as §4.9 says, runs it twice per physical click. `onSquareClick` alone already covers piece squares via bubbling, so one click is one handler call.
**Date:** 2026-10-03

## S6: `MiniBoard` cells carry no `data-square` attribute
**Why:** e2e finds practice-board squares page-wide by `[data-square=…]`. Mini boards with the same attribute would trigger strict-mode multiple-match errors.
**Date:** 2026-10-03

## S6: the practice RNG lives in `useState(createRng)` instead of a `useRef` (`rngRef`)
**Why:** Passing `rngRef.current` as a prop is a ref read during render, which oxlint flags (`react(refs)`). A lazy `useState` initializer has the same §4.9 semantics: created once on mount, `?seed=<int>` → `mulberry32`, otherwise `Math.random`, and kept across band/mode changes.
**Date:** 2026-10-03

## S6: `PracticePanel` is keyed by `bandId`
**Why:** It resets the panel's local selected square when the band changes, the same way `ExplorePanel` resets its cursor (§1.2: use keys, not syncing effects).
**Date:** 2026-10-03

## S6: drag-and-drop verified with a throwaway multi-step Playwright drag (not committed)
**Why:** §7 leaves dragging to a manual check. A realistic drag (12 mouse-move steps) of d2→d4 gives "Not the line" and the pawn snaps back; e2→e4 is accepted and the opponent replies. Playwright's single-step `dragTo` reports the drop on the source square, so it isn't a valid way to test this.
**Date:** 2026-10-03

## S6b: progressive disclosure replaces the fit-all initial view (David, 2026-10-03)
**Why:** The S4 flag confirmed fit-all is unreadable on real data (≈0.07 zoom). The canvas now opens on root + its children (≈0.6 zoom, ≈130 px nodes, verified in `test-results/initial.png`); clicks and `+N` toggles reveal replies, and "Expand all" shows the full board. See spec §2 and §4.9.
**Date:** 2026-10-03

## S6b: `expandPath` uses `Object.hasOwn` for the unknown-id check
**Why:** `band.nodes['constructor']` resolves to `Object.prototype.constructor`, so an `in` or truthiness check wouldn't throw; the tests require ids like `constructor` to be rejected.
**Date:** 2026-10-03

## S6b: `updateDrill` is a `useCallback` keyed on `[drill.nodeId, expanded, band]`
**Why:** `PracticePanel`'s opponent-reply effect depends on its `setDrill` prop. A fresh function on every `App` render would restart the 400 ms timer on unrelated re-renders, such as a toggle click while the opponent is "thinking". The rng is still consumed only when the timer fires, so seeded runs stay deterministic.
**Date:** 2026-10-03

## S6b: the focus effect's deps are `[focus.ids, focus.seq, fitView]` (§4.9 says `[focus.seq, fitView]`)
**Why:** The repo's oxlint enables `react-hooks/exhaustive-deps`, which flags the missing `focus.ids`. Every `focusOn` creates a new `ids` array and a new `seq` together, so adding `ids` doesn't change when the effect fires (once per focus request; re-focusing the same ids still glides) and avoids a lint-disable directive.
**Date:** 2026-10-03

## S7 review fix: a drop back on the source square is not a move
**Why:** react-chessboard starts a drag after 1px, so a jittery click or drag-back called `onPieceDrop` with `targetSquare === sourceSquare`; that submitted e.g. `e2e2` and showed "Illegal move". `onPieceDrop` now returns false without submitting. A new e2e regression test failed before the fix and passes after.
**Date:** 2026-10-03

## S7 review fix: re-clicking the active band or mode is a no-op
**Why:** `changeBand` / `changeMode` reset the drill, expansion and viewport even when nothing changed. They now return early when `next` equals the current value.
**Date:** 2026-10-03

## S7 review fix: explorer 200 bodies are validated before caching or returning
**Why:** A 200 without a `moves` array (or with non-numeric counts) was cached and would poison later `build-tree` runs. Such bodies now throw an `Error` containing `malformed` and aren't cached, and an already-cached malformed file counts as a miss (consistent with §4.4's "fails to parse → miss"). New unit tests cover both.
**Date:** 2026-10-03

## S7 review fix: one UCI→move helper and one start FEN
**Why:** `drill.ts` duplicated `format.ts`'s UCI→move code. `format.ts` now exports `playUci`, which `drill.ts` reuses, and `drill.ts` and `ExplorePanel` both use chess.js's `DEFAULT_POSITION` instead of a hardcoded FEN.
**Date:** 2026-10-03

## Known gaps at close-out
- Vite warns the bundle is >500 kB (React Flow + react-chessboard + chess.js + the tree JSON); no code-splitting yet.
- At the initial ~0.6 zoom the node text is small; mini boards are recognizable but labels need a zoom-in to read comfortably.
- The tree is a snapshot of Lichess data from 2026-10-03; refreshing needs `LICHESS_API_KEY` and rewrites `generatedAt` (that diff is expected).
- §7's manual browser walkthrough was covered by Playwright plus screenshots, not by a human; a full drag-to-move is only exercised by a throwaway check and the drop-back regression test.
**Date:** 2026-10-03
