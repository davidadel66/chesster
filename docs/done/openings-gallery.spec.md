# Spec: openings-gallery

`#/openings` becomes a full-screen, animated **openings gallery**, with one opening per screen. The animation has four beats:
1. **3D board:** the board, in the app's own wood style and piece set, is tilted in 3D and plays the opening's fixed moves (the trunk).
2. **Flatten:** it then **flattens to 2D and shrinks into the tree's root node**.
3. **First branches:** curves draw out to mini-board cards for each common Black reply (with White's answer).
4. **Second branches:** from each card, the next replies branch out as compact move pills.

Stats sit beside the scene. ← / → keys, on-screen arrows, or a scroll gesture move to the next opening.

David's direction (2026-10-03): dark mode, no 3D pieces/lighting, the same design as the study tab, and the 3D→2D board-to-tree transition. **Built with CSS 3D transforms + SVG, not three.js** (David agreed).

Status: [ ] = not started, [x] = done.

## 1. Codebase context

Read `CLAUDE.md`, `docs/done/app-shell.spec.md` (tokens, conventions), `docs/done/side-moves.spec.md`, and `docs/active/multi-opening.spec.md` §4.1–§4.5. Reuse these:

**Data:**
- `OPENINGS` / `AVAILABLE` / `openingById` come from `src/openings.ts`, and `BANDS` / `DEFAULT_BAND` from `src/openings.ts`. `BandConfig` has `id` and `label`.
- **Stats:** `src/data/openings.stats.json` is shaped `{ generatedAt, openings: { [id]: { [bandId]: OpeningBandStats } } }`, with `OpeningBandStats` in `src/tree/stats.ts`.
  - Fields include `reach`, `games`, `white/draws/black`, `evalAtRoot`, `lines`, `maxDepth`, `punishable`, `punishRate` and `opening: {eco, name} | null` (commit f665c11).
  - `branches` has two levels:
    - Each first-level entry has `san`, `share`, `reply` (string | null) and `children[]`.
    - Each child has `san` and `share`.
  - At most 5 entries per level.
- **The gallery loads no tree/evals/notes JSON.** It replays the config trunk plus branch SANs with chess.js to get FENs.

**UI pieces:**
- `MiniBoard` (`src/components/MiniBoard.tsx`: CSS-grid board, wood colours as JS constants, `defaultPieces`).
- `BandSwitcher` (`src/components/BandSwitcher.tsx`; its prop is `bands: BandTree[]` today), plus `formatEval`, `formatPercent`, `formatLine` and `moveLabel`.

**Routing:** `#/openings` renders `OpeningsPlaceholder`, chosen in `Root.tsx`. e2e test 24a in `e2e/app.spec.ts` counts and clicks `opening-link-*`.

**Conventions:**
- Plain CSS tokens in `App.css` (no colour literals outside `:root`).
- Vitest is for pure logic, Playwright for UI.
- Reduced motion is honoured.
- Typed JSON imports use a `.d.json.ts` shim (`allowArbitraryExtensions`).
- e2e reads JSON with `readFileSync`.

## 2. Decisions

| Decision | Why |
|---|---|
| **CSS 3D + SVG, no three.js** | It uses the app's exact board look, keeps labels crisp, and adds about 0 kB; deterministic to test |
| **Level 1 = mini-board cards; level 2 = compact pills** (`4…Bc5 · 40%`), no boards | Up to 25 level-2 nodes can't show readable boards at 1440×900; the pills keep "and so on" legible |
| **The tree scales to fit:** lay out at natural size, then apply a uniform scale ≤ 1 so it fits the stage | One rule that always fits, with no special truncation cases |
| **`AnimatedBoard`:** pieces are absolutely-positioned SVG elements keyed by a stable piece id and moved with CSS `transform` transitions | Pieces visibly glide; React re-renders once per move |
| **All phase timers are scheduled at mount with absolute delays** from the pure `galleryTimeline` | Playwright's `page.clock` can fast-forward them reliably; there are no chained timers |
| **Switching opening or band remounts the stage,** keyed by `${id}:${band}`, with a CSS **enter** animation (fade plus 4% slide, 400ms) and no exit animation | There's only ever one stage in the DOM (Playwright strict mode), and nothing needs a timer to unmount |
| **The gallery is `React.lazy`-loaded,** with fallback `<div data-testid="loading">Loading…</div>` | Lean landing and study bundles |

## 3. Out of scope

- three.js and WebGL, 3D models, lighting, sound.
- Landing redesign.
- More than 2 branch levels.
- Clicking tree nodes to jump into the study app.
- Per-opening deep-link URLs (`#/openings/<id>`).
- Touch/swipe, and mobile below 1200px.
- Autoplay that advances to the next opening.
- Re-layout on window resize (the layout is measured once per mount).
- Edits to `src/tree/stats.ts` or `scripts/build-stats.ts`.
- Sharing a card component with `PositionNode` (matching styles only).

## 4. Design

### 4.1 Files

```
src/gallery/pieceTracking.ts (+ .test.ts)   pure
src/gallery/timeline.ts (+ .test.ts)        pure
src/gallery/branchLayout.ts (+ .test.ts)    pure
src/gallery/AnimatedBoard.tsx
src/gallery/GalleryStage.tsx
src/gallery/GalleryStats.tsx
src/gallery/Gallery.tsx                     default export, React.lazy target
src/data/openings.stats.d.json.ts           NEW shim declaring the default export as the stats file type (export the type from stats.ts if not already)
src/components/BandSwitcher.tsx             prop widened to `bands: { bandId: BandId; label: string }[]` (study callers still pass BandTree[], which fits)
src/components/MiniBoard.tsx                export LIGHT/DARK square colour constants
src/Root.tsx                                `openings` → lazy Gallery; OpeningsPlaceholder.tsx deleted
src/App.css                                 gallery styles (tokens only; new tokens allowed in :root)
e2e/gallery.spec.ts                         NEW (gallery e2e lives here)
e2e/app.spec.ts                             test 24a mapping only (§5)
```

### 4.2 `pieceTracking.ts`

```ts
export interface PlacedPiece { id: string; piece: string /* 'wP','bN' */; square: string }
export function trackPieces(uciMoves: string[]): PlacedPiece[][] // frame 0 = initial position; frame k = after k moves
```

**Ids:** a piece's id is its starting square plus its type (e.g. `'wP-e2'`), stable for the whole game.

**Per move:**
- **Normal move:** the mover's square changes.
- **Capture:** the captured piece is removed from later frames.
- **Castling:** the king and the rook both move.
- **En passant:** removes the passed pawn.
- **Promotion:** keeps the id and changes `piece`.

Moves are validated with chess.js, and an illegal move throws.

### 4.3 `timeline.ts`

```ts
export type GalleryPhase = 'board3d' | 'flatten' | 'branch1' | 'branch2' | 'done';
export interface GalleryTimeline { moveStarts: number[]; flattenAt: number; branch1At: number; branch2At: number; doneAt: number }
export const INTRO_MS = 600, MOVE_MS = 700, MOVE_GAP_MS = 250, FLATTEN_MS = 900, BRANCH_MS = 1300, STAGGER_MS = 120, DRAW_MS = 600;
export function galleryTimeline(trunkLength: number): GalleryTimeline
export function phaseAt(t: number, tl: GalleryTimeline): GalleryPhase
export function movesPlayedAt(t: number, tl: GalleryTimeline): number
```

**Timeline:**
- `moveStarts[i] = INTRO_MS + i*(MOVE_MS+MOVE_GAP_MS)`.
- `flattenAt = moveStarts[last] + MOVE_MS + MOVE_GAP_MS`.
- `branch1At = flattenAt + FLATTEN_MS`.
- `branch2At = branch1At + BRANCH_MS`.
- `doneAt = branch2At + BRANCH_MS`.

**`phaseAt`:** `'board3d'` when `t < flattenAt`, `'flatten'` when `t < branch1At`, `'branch1'` when `t < branch2At`, `'branch2'` when `t < doneAt`, otherwise `'done'`. An exact boundary value goes to the later phase.

**`movesPlayedAt`:** the count of `moveStarts[i] ≤ t`.

**Totals:** 5 plies give `doneAt` = 8850 ms; 3 plies give 6950 ms.

**Staggers** (used by the component, and they fit inside `BRANCH_MS`):
- The level-1 edge `i` starts at `branch1At + i*STAGGER_MS` and draws over `DRAW_MS`. Its card appears at the edge's end.
- **All level-2 children of level-1 parent `i`** start together at `branch2At + i*STAGGER_MS`.
- The maximum is 4×120 + 600 = 1080 ≤ 1300.

### 4.4 `branchLayout.ts`

```ts
export interface StageSize { width: number; height: number }
export interface LaidNode { key: string; level: 0 | 1 | 2; x: number; y: number; w: number; h: number; boardSize: number | null; san: string | null; share: number | null; reply: string | null; fen: string; parentIndex: number | null }
export interface LaidEdge { key: string; from: string; to: string; level: 1 | 2; path: string; width: number; top: boolean /* most popular at its level under its parent */ }
export interface BranchLayout { nodes: LaidNode[]; edges: LaidEdge[]; scale: number; root: LaidNode }
export function layoutBranches(input: { trunk: string[]; branches: OpeningBandStats['branches']; stage: StageSize }): BranchLayout
```

**Natural-size boxes** (`w × h`, before scaling):

| Node | Size |
|---|---|
| Root | `boardSize 220`, box 220 × 244 (220 board + 24 label row) |
| Level 1 | `boardSize 120`, box 148 × 190: 8px padding, 22px label, 120 board, 20px reply line, 12px padding. When `reply` is null the box is still 190 tall |
| Level 2 | `boardSize null`, pill 132 × 26 |

**Columns:** root `x = 0`. Level 1 at `x = 220 + 120`. Level 2 at `x = level1.x + 148 + 90`.

**Vertical layout** (a tidy tree with mixed sizes; gaps are 14px between level-1 subtrees and 6px between pills):
- **Level-1 span:** `span(level1) = max(h(level1), Σ pill heights + gaps of its children)`.
- **Stacking:** level-1 subtrees stack in `branches` order. Each level-1 node is vertically centred in its span, and its pills are centred on it.
- **Root:** vertically centred on the whole stack.

**Scale-to-fit:**
- `scale = min(1, (stage.width - 40) / naturalWidth, (stage.height - 40) / naturalHeight)`.
- All `x`, `y`, `w`, `h` and `boardSize` are multiplied by `scale`.
- Then offset so the tree is centred in the stage, with a minimum 20px margin.

**FENs** (chess.js from the trunk position):
- Root: the trunk position.
- Level 1: root plus `san` plus `reply`, if any.
- Level 2: the level-1 fen plus `san`.

**Edges:**
- The path is a horizontal cubic from the parent's right-middle to the child's left-middle: `M x1 y1 C xm y1, xm y2, x2 y2`, where `xm` is the midpoint x.
- `width = (1.5 + 6*share) * scale`.
- `top` is true for the first child of each parent, since branches are already share-ordered.

**Keys:**
- `'root'` for the root.
- The `san` for a level-1 node.
- `${parentSan}>${san}` for a level-2 node.

### 4.5 `AnimatedBoard`

Props are `{ moves: string[]; played: number; size: number }`.
- **Squares:** a static 8×8 grid in `MiniBoard`'s exported colours.
- **Pieces:** `trackPieces(moves)[played]`, rendered as `<div className="ab-piece" data-piece-id>`, each `size/8` square, containing `defaultPieces[piece]()`.
  - Each has `transform: translate(col*s, row*s)` and `transition: transform 700ms cubic-bezier(.2,.8,.2,1)`.
  - Removed pieces unmount.
- **Root:** `<div data-testid="animated-board" data-played={played}>`.

### 4.6 `GalleryStage` (one opening × band)

**Measuring:**
- Measure the stage once with `useLayoutEffect` + `getBoundingClientRect()`, and store `{width, height}`.
- Render nothing inside the stage until it's measured, then compute `layoutBranches` once (memoized).

**Timers:**
- On mount (after measuring) and unless reduced motion is on, schedule **every** event at once with absolute delays from `galleryTimeline`:
  - Each `moveStarts[i]` sets `played = i+1`.
  - `flattenAt`, `branch1At`, `branch2At` and `doneAt` set the phase.
- Clear them all on unmount.

**Board element:** `<div className="g-board3d" data-testid="g-board3d">`, holding an `AnimatedBoard` at **440px**.
- `position: absolute`, at `left = (W−440)/2` and `top = (H−440)/2` (stage coordinates), with `transform-origin: center`.
- **`board3d` phase:** `transform: perspective(1400px) translate(0px, 0px) scale(1) rotateX(52deg) rotateZ(-10deg)`, plus a soft token shadow.
- **`flatten` and later:** `transform: perspective(1400px) translate(dx, dy) scale(k) rotateX(0deg) rotateZ(0deg)`.
  - `dx = (root.x + root.boardSize/2) − W/2`, `dy = (root.y + root.boardSize/2) − H/2`, and `k = root.boardSize/440`.
  - `transition: transform ${FLATTEN_MS}ms ease-in-out`.
  - The function lists match, so the browser interpolates each component.

**Root node:**
- From `branch1` on, render `<div className="g-node g-node--root" data-testid="gallery-node" data-level="0" data-key="root">` positioned at `root` (x, y, w, h).
- It holds only the label row under the board area: `Start · {moveLabel(trunk.length−1, trunkSan.at(-1))}`. The board itself **is** the flattened `g-board3d`.

**Edges:**
- One `<svg className="g-edges">` sized to the stage, with a `<path>` per edge.
- Edges use `stroke-dasharray = length` and an animated `stroke-dashoffset`, from length to 0 over `DRAW_MS`, using a CSS animation with an inline `animation-delay` from the staggers in §4.3.
- Colours are `--edge`, or `--accent-strong` when `top`.

**Level-1 cards:**
- `<div className="g-node" data-testid="gallery-node" data-level="1" data-key={key}>` at (x, y, w, h).
- Contents: a label `{moveLabel(trunk.length, san)} · {formatPercent(share)}`, then `<MiniBoard fen size={boardSize}/>`, then the reply line `→ {moveLabel(trunk.length+1, reply)}` (empty if null).
- They enter with a CSS animation (opacity 0 → 1, scale .85 → 1, 300ms), delayed so they appear as their edge finishes.
- Card styling matches `PositionNode`: `--surface-2`, `--border`, radius 10px, label `--text`, reply `--success`.

**Level-2 pills:**
- `<div className="g-pill" data-testid="gallery-node" data-level="2" data-key={key}>{moveLabel(trunk.length+2, san)} · {formatPercent(share)}</div>`, with the same enter animation and its parent's stagger.
- Styled `--surface` with a `--border` border, 12px text, radius 13px.

**Visibility:** nodes and edges for a level are rendered only once the phase reaches that level (`branch1` and later for level 1, `branch2` and later for level 2). Their CSS animations handle the staggered appearance.

**Reduced motion** (`matchMedia`, checked once):
- `phase = 'done'` and `played = trunk.length` on first render.
- No timers.
- All transitions and animations off (`.g-reduced *` gets `animation: none; transition: none`).

**Root element:** `<section className="g-stage" data-testid="gallery-stage" data-opening-id data-band data-phase data-scale={layout.scale.toFixed(3)}>`. It has a CSS enter animation and `key={`${id}:${band}`}` from its parent.

### 4.7 `GalleryStats` (right column, 380px, vertically centred)

- **Opening identity:**
  - `<div className="g-eco">{opening?.eco ? opening.eco + ' · ' : ''}{index+1} / {count}</div>`.
  - `<h1 data-testid="gallery-title">{config.name}</h1>` (44px).
  - `<p className="g-trunk">{formatLine(trunkSan)}</p>`.
  - `<p className="g-blurb">{config.blurb}</p>`.
- **W/D/L:** `<div data-testid="gallery-wdl">`, three flex segments sized by fraction (`--eval-white` / `--muted` / `--eval-black`), followed by the text `White {W} · Draw {D} · Black {B}` using `formatPercent`.
- **Stats grid** (4 cells, value + caption):
  - `gallery-reach`: `formatPercent(reach)` / "of games at this level"
  - `gallery-lines`: `{lines}` / "lines to learn"
  - `gallery-punish`: `punishRate > 0 ? '1 in ' + Math.round(1/punishRate) : '—'` / "opponent replies you can punish"
  - `gallery-eval`: `formatEval(evalAtRoot)` / "engine eval after the opening"
- **CTA:** `<a className="btn-primary btn-large" data-testid="gallery-cta" href={`#/learn/${id}`}>Study the {config.name} →</a>`.

### 4.8 `Gallery`

**Layout:**
- `<main className="gallery" data-testid="gallery" data-index={index} data-count={count}>`, sized `100vh` on `--bg`.
- **Top bar** (`height: var(--header-h)` = 56px):
  - `brand-link`, then the label `Openings`.
  - `BandSwitcher` (local band state, default `DEFAULT_BAND`, bands from `BANDS` mapped to `{bandId: id, label}`).
  - The dot indicator.
  - `gallery-prev` / `gallery-next` (`aria-label`s "Previous opening" / "Next opening"), disabled at the ends with no wrap.
- **Body:** a grid with the stage on the left (`1fr`) and stats on the right (`380px`), `height: calc(100vh − var(--header-h))`.

**List:** `OPENINGS` filtered to ids in both `AVAILABLE` and `stats.openings`. If it's empty, show `<p data-testid="gallery-empty">` linking to `#/learn/italian`.

**Keys:** ArrowRight/ArrowLeft on `window`.

**Wheel:** a native `wheel` listener on the `main` element with `{ passive: false }`, which calls `preventDefault()` on every event.
- It accumulates `deltaY`. When `|acc| ≥ 60`, it steps one opening in the sign's direction, resets `acc`, and starts a **900ms lock from the step**.
- During the lock, events are prevented and ignored, and `acc` stays 0.
- `deltaY` is used as-is; for `deltaMode !== 0`, multiply by 40.

## 5. Tests

**Vitest** (a test-writer writes these first):
- **`pieceTracking.test.ts`:**
  - The initial frame has 32 pieces with the expected ids.
  - The exact squares through the Italian trunk.
  - A capture removes the captured piece.
  - All four castlings move king and rook.
  - En passant and promotion.
  - An illegal move throws.
- **`timeline.test.ts`:** exact numbers for 5 and 3 plies, `phaseAt` boundaries, `movesPlayedAt`, and the stagger bound (4×120 + 600 ≤ BRANCH_MS).
- **`branchLayout.test.ts`:**
  - Use real branches from the committed Italian stats (all 3 bands) and synthetic worst cases (5 × 5).
  - Stage sizes 1060×844 (the 1440×900 body minus the stats column) and 700×500.
  - Node counts are exactly 1 + Σ level-1 + Σ level-2.
  - **No two node boxes (x, y, w, h) overlap.**
  - All boxes lie within the stage, with a 20px margin (±0.5).
  - Levels are ordered left to right, and each level-1 node is centred on its pills (±1).
  - `scale` is ≤ 1 and equals the formula.
  - FENs are legal and correct for a known Italian branch.
  - Edge paths start at the parent's right-middle and end at the child's left-middle, and edge widths follow the formula.

**Playwright** (`e2e/gallery.spec.ts`). The clock recipe is a requirement; a test-writer verifies it first with G1:

```
await page.clock.install({ time: 0 });
await page.goto('/#/openings');
await page.clock.runFor(500);                         // let React 19's Suspense reveal timer fire
await expect(page.getByTestId('gallery-stage')).toBeVisible();
// then advance with page.clock.runFor(ms) past each timeline mark (+50ms)
```

- **G1:**
  - `gallery` has `data-index=0` and `gallery-title` equals the first available opening's name.
  - `data-phase` goes `board3d` → `flatten` → `branch1` → `branch2` → `done` as the clock passes each mark from `galleryTimeline(trunk.length)`.
  - `animated-board` `data-played` equals the trunk length before `flatten`.
- **G2:** at `done`:
  - The level-1 `gallery-node` count equals `branches.length` for the default band. Their label texts equal `moveLabel(trunk.length, san) · formatPercent(share)` in order.
  - The level-2 count equals Σ `children.length` exactly.
  - Exactly 1 level-0 node.
- **G3:**
  - ArrowRight → `data-index=1`, the title equals the second available opening's name, and `data-phase=board3d`.
  - `gallery-prev` is disabled at 0, and `gallery-next` is disabled at the last index.
  - Two wheel events of `deltaY` 120, 200ms apart, advance exactly one opening.
  - (The parts needing a second opening are red while only the Italian is available.)
- **G4:** `gallery-cta` href is `#/learn/<id>`; clicking it shows the study h1 with that name.
- **G5:** `band-1800plus` → `gallery-reach` text equals `formatPercent(stats.openings[id]['1800plus'].reach)`, and `data-phase=board3d` (remounted).
- **G6:** with reduced motion, `data-phase=done` on first render. The level-1 and level-2 counts match G2.
- **G7:** `nav-openings` from `#/learn/italian` → `gallery` is visible.
- **G8 (3D→2D lands on the root):**
  - Advance to `done`, then wait 1500ms of **real** time, because CSS transitions run on the real clock.
  - Assert that the `g-board3d` bounding box matches the level-0 node's board area (`x`, `y` ±3px, width ±3px of `root.boardSize`) from a `layoutBranches` recomputation.
  - If that's awkward, assert against the level-0 node's top-left and its width.
- **Screenshots:** `test-results/gallery-3d.png` (after 2 trunk moves, plus 800ms real time) and `test-results/gallery-tree.png` (at `done`, plus 1500ms real time).

**Test 24a in `e2e/app.spec.ts`** (the only permitted edit there):
- "`openings-placeholder` with `AVAILABLE.length` links" becomes "`gallery` has `data-count` equal to the number of `AVAILABLE` ids with stats".
- "Clicking `opening-link-*`" becomes "clicking `gallery-cta` for that opening, after navigating to it with ArrowRight".

**Stats JSON:** e2e loads it with `readFileSync` (`stats.openings[id][band]`).

## 6. Stages

The gallery shows whatever openings are `AVAILABLE` with stats, so it can be built now with the Italian alone. It grows as multi-opening O3/O4 land.

- [x] **G1 Pure logic (TDD):** `pieceTracking`, `timeline`, `branchLayout` + tests.
- [x] **G2 Gallery UI:**
  - A test-writer writes `e2e/gallery.spec.ts` (G1–G8) first, verifying the clock recipe on G1.
  - Then the UI: `AnimatedBoard`, `GalleryStage`, `GalleryStats`, `Gallery`, the lazy route, the BandSwitcher prop, the stats shim, the 24a mapping and the styles.
  - Gates: `npm test`, lint, build (the gallery chunk is separate), colour grep, `npm run e2e`. G3's second-opening parts are red until more openings are AVAILABLE; report them.
  - Read both screenshots and describe them.
- [x] **G3 Verify:** re-run with all 5 openings once multi-opening O3/O4 land, then code-reviewer and close-out.
