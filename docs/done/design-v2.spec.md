# Spec: design-v2

Implement David's Claude Design export **"Chess Tree v2"** (`design/extracted/Chess Tree v2.dc.html` + `opening-stage.js`) across the whole app:
- **Light theme**, **Inter + Instrument Serif**, and **modern transitions** (route view-transitions, micro-interactions, scroll reveals).
- **Landing**, redesigned per the design.
- **Openings gallery** as a **three.js** scene: a 3D wooden board and pieces play the trunk, and reply cards float above the board, joined by curves.
- **Study Explore** in the design's 3-column layout.
- **A new focused Practice mode:** the tree is hidden, you play White, and lines auto-advance with session counters. A missed line comes back sooner.

**The authoritative visual reference is `docs/active/design-v2.inventory.md`**, which records every measurement, string and colour in the design and maps it to app components. Where this spec says "per inventory §X", match the inventory exactly unless this spec overrides it.

Status: [ ] = not started, [x] = done.

## 1. David's decisions (2026-10-04)

**Product decisions:**
- **Keep our 3 real rating bands** (Under 1400 / 1400–1800 / 1800+). The design's 4 bands (800+ … 2000+) are placeholders.
- **Gallery = the design's three.js stage**, replacing the CSS-3D board → 2D tree gallery we just built.
- **Study tree keeps one White reply per position.** The design's multiple White branches are placeholders. Adopt the design's vertical tree look.
- **Practice:** a focused, tree-less session that keeps practicing lines. No LLM tutor yet.
- **Light everywhere, Inter + Instrument Serif, modern transitions.**

**Coordinator decisions** (resolving the inventory's §8 "Decide" items; David can veto at approval):

| Topic | Decision | Why |
|---|---|---|
| Piece set | **Keep react-chessboard's cburnett `defaultPieces`** everywhere. Don't ship `design/extracted/pc/*.svg` | The design's set looks like Lichess "maestro", which is likely CC BY-NC-SA (non-commercial). Cburnett is already licensed for use and looks nearly identical |
| Header | 64px everywhere (inventory §1.9); the serif brand is 26px | Matches the design |
| Last-move highlight | `rgba(155,199,0,.42)` on the main boards **and** on every mini board (tree cards, gallery cards, landing cards) | Matches the design |
| Landing visuals | **Animated**, with the design's composition as the end state. The hero board loops the trunk; §01 grows the tree when revealed; §02 is a still with an arrow drawing in; §03 plays a practice line | David asked for modern transitions; the design's stills are the end states |
| Landing nav "Start learning" | `#/openings` (the gallery) | The gallery is the entry point; "Start with the Italian" covers the direct study path |
| Landing opening cards | Link to `#/learn/<id>` | Per-opening gallery deep links stay out of scope |
| "About" in the footer | Dropped | No page exists |
| §02 arrow (c4→f7) | Kept, as a hardcoded landing decoration on the static 3.Bc4 position | It illustrates the real note's idea ("the bishop aims at f7") |
| Practice "comes back" copy | **Built:** a line completed with ≥ 1 slip is re-queued to come back after 2 other lines | Makes the design's copy true; it's the spaced-repetition-lite item from BACKLOG |
| "This round" segments | One segment per **root reply** (≤ 5). Green once a line through that reply is completed this round, blue for the current one, grey for pending. The round resets when all are green | 28–45 leaves won't fit as segments; root replies match how a learner thinks ("I've done the Bc5 and Nf6 lines") |
| Practice line selection | Pick a **whole line up front**: a leaf weighted by `pathShare`, preferring leaves under root replies not yet green this round. The retry queue comes first | Needed for rounds and retries; still frequency-weighted |
| Practice hides the eval bar, material and why-note | Yes, as the design does. The why-note for the **completed line** stays reachable through the line name shown at the end | "All from memory" |
| Session counters reset | On band or opening change; they survive line changes | Matches session semantics |
| Study band control | A **dropdown chip** in the header (design), with a menu of 3 items keeping the testids `band-<id>`. The gallery keeps the **segmented** control | Matches the design per screen |
| Study tree node card | One card per `TreeNode`: an 80px mini board, the label `{moveLabel} {share%}`, **plus a second line `→ {reply}`** (the design omits it, but it's how the tree teaches) | Keeps the repertoire visible in Explore |
| Tree controls | Keep `+N`/`−` node toggles (styled as the design's dashed chip), Expand all and Collapse (as small text buttons in the "Opening tree" header bar), the zoom control "− 100% +", and the material chip on nodes | Keeps existing behaviour and tests while matching the look |
| Material rows (study) | Label left ("■ Black" / "□ White"), captured-piece icons plus the lead right, "—" when level | Keeps David's earlier ask (see captured pieces) in the design's row format |
| Note card title | `{moveLabel} — {opening name}`, plus a "Main line" badge when the move is its parent's `children[0]`. At cursor −1, keep "Starting position" / "Step forward to see why each move is played." The opening name is the name of the node reached at the cursor (the root's for trunk plies) | Inventory §8.4 |
| Gallery punish stat | A **count**, `stats.punishable` (London shows **0**), captioned "opponent replies you can punish" | Design; honest |
| Gallery blurbs | Keep our `config.blurb` (American spelling) | Already real copy |
| Typography | Typographic apostrophes (’) in all new copy | Inventory §10.3 |
| Design bugs | Don't copy any of them (inventory §10): CTA spacing, the eval label clipping (keep a ≥ 20px bar label area), wrapping W/D/L labels, stage lifecycle leaks | — |

## 2. Codebase context

Read first:
- `CLAUDE.md` and `docs/done/{app-shell,side-moves,multi-opening,openings-gallery,branch-replay}.*`.
- **The inventory**, including its §11 testability notes.
- This spec's §3, which carries the verified tech facts.

**Current state, in brief:**

- **Tokens and dark mode:**
  - Dark tokens live on `:root` in `src/App.css`, and no colour literals appear outside `:root` (grep rule).
  - `TreeCanvas` sets `colorMode="dark"`.
  - The font is `system-ui`.
  - The header is 56px (`--header-h`).
- **Study:**
  - `App.tsx` lays out a header (BandSwitcher segmented, ModeToggle) above `.app-body`, a grid of `aside.tree-panel` (380) and `section.study`.
  - `section.study` holds `StudyBoard` (eval bar plus a 700px react-chessboard board), `.moves-panel` (260, with `MaterialRow`s, opening block, step row and `MoveRows`) and `.note-below`.
  - `TreeCanvas` (React Flow, **LR** tidy layout in `src/layout.ts`) renders `PositionNode` cards with `MiniBoard` (CSS grid, cburnett pieces), the `node-toggle` and the `node-material` chip.
- **Practice:**
  - `PracticePanel` plus the pure state machine `src/drill.ts`.
  - It samples opponent moves **per node**, with `playOpponentMove(state, rng)` weighting by share.
  - Seeding: `?seed=` → `mulberry32`.
  - It has `drill-status`, `drill-restart`, `drill-next`, `drill-hint` (auto after 2 wrong) and `drill-line` (`data-line`).
- **Gallery:**
  - `src/gallery/` contains `Gallery`, `GalleryStage` (CSS-3D board → flatten → 2D tree via `branchLayout`), `AnimatedBoard`, `pieceTracking`, `timeline`, `GalleryStats` and `BandSwitcher` (segmented).
  - It's driven by `openings.stats.json` (`branches` has two levels: `san`, `share`, `reply`, `children[]`).
  - It's a lazy chunk.
- **Landing:** `Landing.tsx` (hero + `LandingDemo` + 3 feature cards + footer), with the Italian preload in its body.
- **Routing:** `src/route.ts` `useRoute` (`useSyncExternalStore` on `hashchange`) and `src/Root.tsx` (lazy gallery, ErrorBoundaries).
- **Data:** `loadOpening(id)` / `OpeningDataContext`, `openings.stats.json` and `AVAILABLE`.

## 3. Verified tech facts

**From the spike** (2026-10-04, `scratchpad/ui-spike`; Playwright repeat-each 20, all green):
- **Fonts** (OFL-1.1, pinned in `dependencies` at **5.3.0**): `@fontsource-variable/inter/wght.css` gives `'Inter Variable'`; `@fontsource/instrument-serif/400.css` and `400-italic.css` give `'Instrument Serif'` (weight 400 only, so no faux bold).
- **View Transitions:**
  - Baseline in Chrome 111+, Safari 18+ and Firefox 144+.
  - Use the manual recipe: `document.startViewTransition(() => flushSync(...))`. `flushSync` is required.
  - Playwright sees only the new DOM.
  - `<html>` intercepts clicks while a transition runs, so keep it ≤ 250ms.
- **Scroll reveal:** IntersectionObserver at a threshold ≤ 0.25 plus `data-active`. Assert with `toHaveAttribute`. Don't use CSS `animation-timeline`.

**From the three.js spike** (2026-10-03, earlier `scratchpad/three-spike`):
- **Versions:** `three@0.186.1` (MIT) and `@types/three@0.186.0`.
- **Plain three, no R3F/drei:** port `opening-stage.js` directly; it's vanilla three.
- **Headless WebGL:** headless Chromium renders WebGL2 via SwiftShader. Playwright adds `--enable-unsafe-swiftshader`; pin `launchOptions.args: ['--use-angle=swiftshader']` for consistency.
- **Bundle:** three is about 160 KB gzip when lazy, and stays out of the main chunk.
- **Deterministic e2e:** assert DOM and data attributes, never pixels.

## 4. Design

### 4.1 Global theme, fonts, transitions

**Tokens:** replace the dark values with the inventory's §1.1 palette (`--bg #faf8f5`, `--surface #fff`, `--surface-2 #f4f1ec`, `--hover #ece7df`, `--border #e5dfd5`, `--text #1c1917`, `--muted #6b645b`, `--accent #1d4ed8`, …). Add:
- `--accent-strong #2563eb`, `--success #166534`, `--danger #b91c1c`, `--edge #8a8174`, `--eval-white #fff`, `--eval-black #1c1917`, `--on-accent #fff`
- `--board-shadow` and the shadow scale from inventory §1.3
- `--font-sans: 'Inter Variable', ui-sans-serif, system-ui, sans-serif` and `--font-serif: 'Instrument Serif', ui-serif, Georgia, serif`
- `--ease-out: cubic-bezier(.2,.8,.2,1)`
- `--header-h: 64px`
- `--last-move: rgba(155,199,0,.42)`, `--select: rgba(29,78,216,.34)`, `--wrong: rgba(185,28,28,.5)`, `--hint-ring: rgba(29,78,216,.85)`

**Colour and contrast rules:**
- Set `color-scheme: light`.
- The colour grep rule stays: no colour literals in `App.css` outside `:root`. 3D colours live in **one** file, `src/gallery/stage/colors.ts`, which is exempt and documented.
- Required contrast: `--muted` ≥ 4.5:1 on every surface, `--edge` ≥ 3:1 on white, and white material-chip text uses `--eval-black` (black chips use `--eval-white`).

**Fonts:**
- `body` uses `var(--font-sans)` with `-webkit-font-smoothing: antialiased` and tabular numbers on all numeric UI.
- The serif (weight 400) goes on the brand (26px, *Tree* in italic) and on display headings: landing h1/h2, gallery title, study header opening name, practice status title, counter values and the moves-panel opening name.

**Components:**
- Buttons, segmented controls, chips, cards and panels are styled per inventory §1.4–§1.7.
- **2D boards** (react-chessboard main boards and `MiniBoard`) follow inventory §1.8, with coordinates at 600 11px.
- **`MiniBoard`** gains an optional `lastMove?: [from, to]` prop that draws `--last-move` squares.

**Route transitions** (`src/route.ts`):
- A module-level `current: Route` is initialised from `location.hash`; `getRoute()` returns it, memoized.
- The `hashchange` listener:
  1. Computes `next`.
  2. Reads `matchMedia('(prefers-reduced-motion: reduce)')` **on every event**.
  3. If `document.startViewTransition` exists and reduced motion is off, calls `document.startViewTransition(() => { current = next; scrollTo(0,0); flushSync(notify) })`.
  4. Otherwise sets `current = next`, then `scrollTo(0,0)`, then calls `notify()`.
- **CSS:** `::view-transition-old(root)` fades out over 160ms; `::view-transition-new(root)` rises 6px and fades in over 220ms (`--ease-out`). Reduced motion sets both animations to `none`.

**Micro-interactions** (under `prefers-reduced-motion: no-preference`):
- **Buttons:** `.btn-primary`, `.btn-secondary`, segmented-control items, `.step-buttons button`, `.gallery-nav button`, practice action buttons and tree-header buttons all get hover `translateY(-1px)` + `--shadow-sm` and active `scale(.98)`, with 150ms transitions. **Never** `.node-toggle`.
- **Cards:** only `.opening-card` (landing) and `.position-node` (the study tree's inner element, **not** `.react-flow__node`) lift on hover (`translateY(-2px)` + `--shadow-md`).
- **Focus:** `:focus-visible { outline: 2px solid var(--accent-strong); outline-offset: 2px }` on `a, button, [role=menuitem]`. It's always on.

**React Flow:** `colorMode="light"`, with the `--xy-*` overrides remapped to light tokens.

### 4.2 Study — Explore (`App.tsx`, `TreeCanvas`, `PositionNode`, `ExplorePanel`, `MoveRows`, `MaterialRow`, header)

Implement inventory §5. Overrides and specifics:

**Page grid:** the header (64) above a 3-column body, `380px minmax(0,1fr) 260px`.
- The moves panel becomes the third page column, the study's right panel (it moves out of `section.study`).
- `section.study` centres the board (620) with the eval bar beside it and `.note-below` (648 wide) underneath.
- Practice uses a different body grid (§4.3).

**Header** (inventory §1.9 / §5.1):
- Left: brand-link + `nav-openings`.
- Centre: the serif opening name `h1`, plus the band **dropdown chip**:
  - `<button data-testid="band-menu" aria-haspopup="menu" aria-expanded>` labelled with the band label and "▾".
  - A menu `role="menu"` of 3 `role="menuitemradio"` items with `data-testid="band-<id>"` and `aria-checked`.
  - It closes on select, Escape or an outside click.
- Right: the Explore/Practice segmented control (the `mode-explore` / `mode-practice` testids stay).
- The trunk text leaves the header (it's shown in the panels).

**Tree panel** (inventory §5.2), on the `--surface-2` background with a dot grid:
- **Header bar:** "Opening tree" (600 13px) on the left. On the right, `expand-all` "Expand" and `collapse-all` "Collapse" text buttons, plus the zoom control `− 100% +`.
  - The zoom control calls React Flow `zoomOut`/`zoomIn`, and the % shows `Math.round(zoom*100)`.
  - Its buttons have `data-testid="zoom-out"` / `"zoom-in"`, and the % has `data-testid="zoom-level"`.
  - React Flow `<Controls/>` is removed.
- **Layout:** top-to-bottom. `src/layout.ts` gains `direction: 'TB' | 'LR'` (default `'LR'`, so existing layout tests are unchanged). The study uses `'TB'`.
  - **TB geometry:** the tidy-tree algorithm with axes swapped. y = depth × (CARD_H + 56); leaf slots are along x with a 12px gap; the parent is centred over its first and last child.
  - **TB card size:** `TB_NODE_WIDTH = 96`, `TB_NODE_HEIGHT = 124`. Exported, with TB-specific guarantees tested like the LR ones.
  - Handles are top and bottom.
- **`PositionNode` card** (the TB variant, inventory §5.2 card):
  - an 80px mini board with last-move squares (the node's learner move, or its opponent move if it has no learner move)
  - label `{moveLabel(opp)} {share%}` (600 11px; the share is muted)
  - a second line `→ {moveLabel(reply)}` (500 11px, `--success`), or empty
  - Root: "Start" + the last trunk move.
  - **States:** selected gets a 2px `--accent` border; on-path gets a 1px `--accent` border at 40% (border, not outline).
  - The **`node-toggle`** is a dashed chip `+N` / `−` centred under the card (inventory's "+N" chip style). The **`node-material`** chip sits at the top-right of the mini board.
- **Edges:** bezier, stroke `--edge`, with on-path edges `--accent` at 2px.

**Centre** (inventory §5.3):
- The eval bar (≥ 20px label area; no clipping) and the board at 620.
- **`.note-below`:**
  - title `{moveLabel} — {opening name}`, plus the badge `<span data-testid="main-line-badge">Main line</span>` when the selected node at that ply is its parent's `children[0]`
  - the note text below it
  - At cursor −1, the existing starting-position copy.

**Right panel** (inventory §5.4):
- `MaterialRow` black at the top: "■ Black" on the left; captured icons + `+N` on the right, or "—" when level.
- The serif opening name (no ECO), then the stats line `{reach%} of games · {games} games`.
- **Step row:** 5 SVG icon buttons (first, prev, **next** as the primary blue, last, replay). The testids stay; `aria-label`s and `title`s stay; disabled is opacity .4.
- `MoveRows` per the inventory, with the current cell solid `--accent` / `--on-accent`.
- `MaterialRow` white at the bottom.

**Branch replay, auto-scroll, keyboard and Home/End** behave exactly as today.

### 4.3 Study — Practice (new focused mode)

**Layout** (inventory §6): with `mode === 'practice'` the body grid is `minmax(0,1fr) 340px`.
- **No tree panel, no eval bar, no material rows, no why-note.**
- The board area is on `--surface-2`, with a 680px board centred.
- **Top label row:** "■ Opponent · typical replies at {band.label}" on the left; on the right `<span data-testid="practice-thinking">Thinking…</span>` while the opponent is replying.
- **Bottom row:** "□ You · White" on the left; "Click a piece, then its square — or drag it." (muted) on the right.

**Board interaction:**
- Click-to-move and drag both stay.
- A selected square shows `--select`. A wrong target flashes `--wrong` for 650ms and **keeps the selection**.
- Hint and show rings use `--hint-ring` (inset 4px box-shadow via `squareStyles`).
- The last move shows `--last-move`.

**Right panel (340):**
1. **Micro label:** `Practice · {config.name}`, uppercase.
2. **Status title** `data-testid="drill-status"`, serif 36, with its colour and sub-copy per state (inventory §6.2 table). The band is phrased as "A common reply at {band.label} is on its way."
   - The done sub is `{line name} · {pct} of games. ` + (`Clean, first try.` | `1 slip; it will come back sooner.` | `{n} slips; it will come back sooner.`), where `pct = formatPercent(leaf.pathShare)`.
   - **Illegal and wrong both show "Not quite".**
3. **Buttons** in a 3-column grid:
   - `practice-hint` "Hint": rings the expected move's from-square. It counts one slip, the first time per move.
   - `practice-show` "Show move": rings from and to, then auto-plays after 700ms. It counts a slip.
   - `practice-skip` "Skip line": starts a new line now; the line number +1, nothing else.
4. **Move list card:**
   - Header: "Line {n}" (`data-testid="practice-line-no"`) on the left. On the right, `<span data-testid="practice-line-name">`, which reads "Hidden until complete" and then the line name.
   - Rows come from `MoveRows` over the played moves. The container is `drill-line` with `data-line=formatLine(sans)`.
5. **Counters:**
   - `practice-done` (value = lines done; caption "lines done")
   - `practice-accuracy` (value `round(100*clean/done)%`, or "—"; caption "first-try accuracy")
   - The "This round" row: `<div data-testid="practice-round">` with one `<span data-testid="round-seg" data-state="done|current|pending">` per root reply, in `children` order.
6. **Done chip:** at the top-centre of the board, `<div data-testid="practice-done-chip">Line complete! Next line coming up…</div>`. The next line auto-starts after **2200ms**.

**Timing:** opponent replies come **550ms** after the learner's correct move (today it's 400ms). The trunk is still played from move 1: White plays e4 and the opponent plays the trunk's Black moves.

**Pure logic** (TDD), in `src/practice/session.ts`:

```ts
export interface PracticeSession {
  bandId: BandId; lineNo: number; done: number; clean: number;
  roundDone: string[];      // root-child ids completed this round
  retry: string[];          // leaf ids queued to come back
  sinceRetry: number;       // lines started since the last retry was queued (retry served after ≥ 2)
  current: { leafId: string; rootChildId: string | null; slips: number } | null;
}
export function newSession(bandId: BandId): PracticeSession
export function leavesOf(band: BandTree): { leafId: string; rootChildId: string | null; weight: number }[] // weight = leaf.pathShare; root-only band → [{leafId:'root', rootChildId:null, weight:1}]
export function pickLine(s: PracticeSession, band: BandTree, rng: Rng): { session: PracticeSession; leafId: string }
export function recordSlip(s: PracticeSession): PracticeSession
export function completeLine(s: PracticeSession, band: BandTree): PracticeSession
export function skipLine(s: PracticeSession): PracticeSession
export function accuracy(s: PracticeSession): string // '—' or e.g. '67%'
export function roundSegments(s: PracticeSession, band: BandTree): { id: string; state: 'done' | 'current' | 'pending' }[]
```

**`pickLine`:**
1. If `retry` is non-empty and `sinceRetry ≥ 2`, take `retry[0]` (FIFO).
2. Otherwise choose among `leavesOf(band)` whose `rootChildId` is not in `roundDone`, weighted by `weight` (one `rng()` call, cumulative pick as in `drill.ts`). If all are done, reset `roundDone = []` first.
3. Set `lineNo + 1`, `sinceRetry + 1`, and `current = {leafId, rootChildId, slips: 0}`.

**`completeLine`:**
- `done + 1`, plus `clean + 1` if `slips === 0`.
- Add `rootChildId` to `roundDone` (dedup).
- If `slips > 0`, push the leaf to `retry` and set `sinceRetry = 0`.
- If the completed leaf was `retry[0]`, shift it.

**`skipLine`:** sets `current = null`; counters are unchanged.

All functions are pure and never mutate their input.

**Drill change** (`src/drill.ts`, backward compatible):
- `startDrill(tree, band, targetLeafId?)`.
- When a target is set, `playOpponentMove` plays the opponent move toward the target (the child on the path to `targetLeafId`) and **does not call `rng`**. Without a target, behaviour is unchanged, so every existing drill test still passes.
- A `targetLeafId` that's unknown, or not a descendant, throws.

**App wiring:**
- `App` holds `practice: PracticeSession` and the `rng`.
- On entering Practice and on each new line: `pickLine` → `startDrill(TREE, band, leafId)`.
- Slips:
  - a wrong attempt counts once per expected move (repeat wrongs at the same move don't add);
  - a hint counts the first time per move;
  - Show move counts each time.
- A band, opening or mode change resets the session.

### 4.4 Gallery — three.js stage (`src/gallery/stage/*`, `Gallery.tsx`, `GalleryStats.tsx`)

Port `design/extracted/opening-stage.js` to TypeScript per **inventory §4**, with all constants verbatim, and fix its defects (inventory §10.6).

**Files:**
- `src/gallery/stage/timeline.ts`: pure. `stageTimeline(trunkLength, nBranches)` → `{ dropEnd, moveStarts[], branchesAt, branchStarts[], doneAt }`, built from the §4.7 constants (drop `n*14ms`/380ms; first move at 700ms; 760ms per ply; `wait(250)`; branch `i` at `i*140`, with ring 260, tube 720 from +120, card 460 from +700).
  - It also exports `phaseAt(t, tl)`, returning `'drop' | 'trunk' | 'branches' | 'done'`.
- `src/gallery/stage/colors.ts`: every 3D colour constant (the documented exception to the colour rule).
- `src/gallery/stage/pieces3d.ts`: lathe and extruded geometry builders, cached per type.
- `src/gallery/stage/cards.ts`: canvas-texture cards (360×468 at 2×), drawn with **cburnett pieces** from react-chessboard's `defaultPieces` rendered to an image. **`renderToStaticMarkup` on the SVG element is allowed here**, then an `Image` from a data URL.
- `src/gallery/stage/Stage.ts`: a class with `constructor(container)`, `play(input)`, `setReducedMotion(b)` and `dispose()`.
  - **Input:** `{ trunk, branches: {san, share, reply}[] }`.
  - **Render loop:** `requestAnimationFrame` while visible. It pauses when `document.hidden` or when an IntersectionObserver says the stage is offscreen.
  - **Camera smoothing:** time-based (`1 - Math.exp(-dt*3)`), not per-frame.
  - **`dispose()`** releases the renderer, geometries, materials, textures, the ResizeObserver and all listeners. StrictMode double-mount must be safe.
- `src/gallery/stage/GalleryStage3D.tsx`: the React wrapper.
  - It mounts a `Stage` in a `useEffect` with cleanup → `dispose`, and calls `play` when `id`/`band` change.
  - It exposes `<div data-testid="gallery-stage" data-opening-id data-band data-phase data-played>`. Phases follow `stageTimeline`, via timers scheduled at play start, mirroring the WebGL animation.
  - It includes the overlays: "Most played replies · {band.label}" plus the trunk, and "Move your cursor to look around".
  - It renders a **visually hidden** list `<ol data-testid="gallery-replies">` with an `<li data-testid="gallery-reply">{moveLabel(trunk.length, san)} · {formatPercent(share)}{reply ? ' → ' + moveLabel(trunk.length+1, reply) : ''}</li>` per branch, for a11y and e2e.
- **Reduced motion:** the final state is rendered once (all pieces in their end squares, all branches drawn, cards shown), with no sway, no bob, and render on demand. `data-phase="done"` is set on first render.
- **WebGL unavailable:** catch the renderer creation. Render the same overlays plus a static 2D fallback: a `MiniBoard` of the trunk end and the hidden reply list made visible, with `data-phase="done"` and `data-fallback="true"`.
- **Band change:** replay with that band's `branches`. The stage remounts on `${id}:${band}`; the design doesn't do this, but our branches differ by band.

**Kept and removed:**
- **Removed from the gallery:** `GalleryStage.tsx` (CSS-3D) and its gallery-only CSS.
- **Kept for the landing §01:** `branchLayout.ts`, `pieceTracking.ts`, `AnimatedBoard.tsx` and the 2D tree rendering. Extract the tree part of `GalleryStage` into `src/landing/BranchTree.tsx` (§4.5).
- **`src/gallery/timeline.ts`** (the old CSS phases) stays only if `BranchTree` uses it; otherwise delete it and its test.

**Layout** (inventory §3):
- **Header:** brand + "Openings", the segmented band control (centre, `band-<id>` testids), clickable dots `gallery-dot`, and the prev/next buttons. `disabled` stays at the ends.
- **Body:** a 2fr/1fr split, with the stage on its radial-gradient background.
- **`GalleryStats`:**
  - eco · index, serif title, trunk, blurb
  - W/D/L bar with three spread labels
  - 4 stat cards: `gallery-reach`, `gallery-lines`, `gallery-punish` (**count**) and `gallery-eval` (caption "engine eval")
  - `gallery-cta` "Study the {name} →" with correct spacing
- **Navigation:** keys, the wheel lock and modifier guards behave as today.

### 4.5 Landing (`src/landing/*`, `Landing.tsx`)

Implement inventory §2 (sections, copy, sizes) with these behaviours:

- **Sticky nav:**
  - 64px, translucent with blur, border always on.
  - Brand (`brand`), `Openings` (`nav-openings`, `#/openings`), and `Start learning` (`nav-start`, `#/openings`).
- **Hero** (`data-section="hero"`):
  - pill "Five openings · real games · engine-checked"
  - h1 `landing-title` "Learn chess openings the way they’re *actually played*."
  - sub copy per the inventory
  - CTAs `cta-start` "Explore openings →" (`#/openings`) and `cta-italian` "Start with the Italian" (`#/learn/italian`)
  - **`HeroBoard`:**
    - a CSS-3D board: `rotateX(52deg) rotateZ(-30deg)`, a 10px wood frame, **standing pieces** counter-rotated per inventory §2.1
    - built on `AnimatedBoard` with an `upright` prop that applies the counter-rotation to each piece
    - loops the Italian trunk at 950ms per ply, holds 2.5s, then remounts via `key`
    - the chip "{moveLabel(last)} · Italian Game"
    - Reduced motion shows the final position.
- **§01** (`data-section="branches"`):
  - eyebrow "01 · Real games", h2 "Every branch you’ll *actually face*.", plus the side copy
  - The panel shows **`BranchTree`** for the Italian at `DEFAULT_BAND`: the root mini board, level-1 cards (board, label, reply, a share bar) and level-2 pills, all via `branchLayout`.
  - When revealed, the edges draw and the cards pop (CSS animations staggered as in the old gallery). Reduced motion shows the end state.
  - It's mounted when the section first becomes active.
- **§02** (`data-section="engine"`, flipped):
  - h2 "Stockfish checks *every move*.", plus copy
  - Visual: a static react-chessboard board at the position after 3.Bc4, with the eval bar (real eval, `formatEval`). A react-chessboard `arrows` entry c4→f7 (`--accent`) appears 400ms after reveal.
  - Caption "Stockfish 19 · depth 20" (from `evals.engine`/`depth` if available, else that literal).
  - A note card "Why 3.Bc4" with the real note.
  - **This is the only react-chessboard on the landing.**
- **§03** (`data-section="practice"`):
  - h2 "Drill it until *it sticks*.", plus copy (inventory §2.4, kept as is since retries are built)
  - Visual: `PracticeDemo`, an `AnimatedBoard` flat at 400px playing the main line at 950ms per ply, ending with the chip `practice-chip` "Line complete!". It starts when active; reduced motion shows the end.
- **Openings** (`data-section="openings"`):
  - h2 "Five openings, *every level*.", sub "Pick your level, from under 1400 to 1800+. The tree adapts to what’s played there."
  - 5 `opening-card`s → `#/learn/<id>`, each with a mini board with last-move squares, the serif name, the trunk and `{reach} of games`
  - `cta-openings` "Explore all openings →" → `#/openings`
- **Footer:** "Chess *Tree* · Game data from Lichess. Analysis by Stockfish." on the left; "Openings · © 2026" on the right.

**Mechanics:**
- `useInView` (IntersectionObserver, threshold 0.2, once; true immediately under reduced motion or without IO) sets `data-active` on `<section data-testid="landing-section" data-section>`.
- **Reveal:** text and visual fade and rise 16px over 600ms, with the visual delayed 120ms.
- **Lazy loading:** the hero is eager. §01 through the footer form one `React.lazy` chunk (`StoryBelowFold`), wrapped in `ErrorBoundary fallback={null}` + `Suspense` with a `story-loading` min-height of 100vh fallback.
- **Italian data:** PracticeDemo and §02 need it (`use(loadOpening('italian'))`). Each sits in its own `ErrorBoundary fallback={null}`.

### 4.6 Removals and cleanups

- Remove the old landing CSS, the `features`, and the old `LandingDemo` (if it's no longer used), along with all gallery CSS-3D rules that nothing uses any more.
- Update `CLAUDE.md`:
  - the theme line goes from dark to light;
  - the gallery description goes from CSS-3D to three.js stage;
  - the Practice description is updated;
  - the piece set stays cburnett.
- Add a `docs/decisions.md` entry superseding "always dark" and "gallery CSS-3D/no three.js", plus the practice session model.
- Never commit `design/` (add `design/` to `.gitignore`). The inventory references it locally.

## 5. Out of scope

- 4 rating bands and data rebuilds.
- Branching White moves in the tree.
- The design's piece SVGs.
- An LLM tutor.
- Deep links to a gallery opening.
- An About page.
- Mobile below 1200px.
- Touch-specific stage hints.
- Persisting the practice session across reloads.
- Changes to the data pipeline.

## 6. Tests

A test-writer writes or updates these before each stage. Existing tests are rewritten **only** where listed.

**Vitest:**
- `src/practice/session.test.ts`:
  - `newSession`
  - `leavesOf` (weights = pathShare; root-only band)
  - `pickLine`:
    - round preference
    - reset when all done
    - the retry served only after ≥ 2 lines, FIFO
    - exactly one `rng()` call when picking by weight, and none when serving a retry
  - `recordSlip`
  - `completeLine` (done, clean, roundDone dedup, retry push and shift)
  - `skipLine`
  - `accuracy`
  - `roundSegments`
  - immutability
  - real-band smoke checks on the Italian 1400–1800
- `src/drill.test.ts` (append):
  - with `targetLeafId`, the opponent moves follow the path, rng is never called, and the drill completes at the target
  - an unknown or non-descendant target throws
  - existing tests are untouched
- `src/layout.test.ts` (append): TB geometry and guarantees (one node per visible node; child y > parent y; siblings' x increasing; no overlap; centred parents).
- `src/gallery/stage/timeline.test.ts`: exact numbers for 3/5/7-ply trunks × 3–5 branches, and `phaseAt` boundaries.
- `src/route.test.ts`: unchanged.

**e2e:**
- **`app.spec.ts`:**
  - Test 18 becomes `light theme: study` and `light theme: landing` (luminance helpers extended with min/max).
  - The landing tests (16, 17, 21, the material landing rows, failed demo load) are rewritten for §4.5.
  - The **practice tests** (4, 5, 11, 12, 20, 25, the practice material/drag/drop-back tests, and any `drill-restart` / `drill-next` / `drill-hint` usage) are rewritten for §4.3:
    - **Happy path, seeded:** compute the line via `newSession` + `pickLine(mulberry32(seed))` + `startDrill(…, leafId)`, play it, and see `practice-done-chip`, then the counters `practice-done`=1 and `practice-accuracy`="100%", then the next line auto-starts after 2.2s (`practice-line-no` "Line 2").
    - **A wrong move:** "Not quite", the selection is kept, then the right move completes the line with 1 slip, so accuracy is "0%" and the sub text includes "it will come back sooner".
    - **Hint:** rings the from-square (check the square's computed box-shadow).
    - **Show move:** auto-plays after 700ms.
    - **Skip line:** the line number +1, and done is unchanged.
    - **Practice hides the tree, eval bar, material and note:** none of `.tree-panel`, `eval-bar`, `material-*` or `move-note` is visible.
    - **Round segments:** the count equals the root children; after one completed line, exactly one `round-seg` has `data-state="done"`.
    - **Drag still works.**
  - **Study tests** that use `move-note-title` "Why …" become `{label} — {name}` (also assert `main-line-badge` on the first child). The band-switch tests open `band-menu` first, then click `band-<id>`. Tests using `nav-openings`, `expand-all`, `collapse-all`, `node-toggle` and `node-material` keep working, since the testids are kept.
  - New: `zoom-in` → `zoom-level` rises; Escape closes the band menu; fonts (`body` starts with `"Inter Variable"`, the study h1 with `"Instrument Serif"`); the route view transition (count `startViewTransition` calls: 1 on a link click, 0 under reduced motion); the focus ring (`rgb(37, 99, 235)` 2px solid, offset 2px).
- **`gallery.spec.ts`:** rewritten for the stage.
  - `#/openings` shows `gallery-stage` with `data-opening-id` = the first available.
  - `data-phase` goes drop → trunk → branches → done under `page.clock` (the same recipe: install, pauseAt(0), goto, runFor(500), then marks from `stageTimeline`).
  - The `gallery-reply` texts equal the stats branches for the default band, in order.
  - ←/→, dots, prev/next disabled at the ends, and a single wheel step.
  - A band change updates `gallery-reach` and the replies, and restarts at `drop`.
  - `gallery-punish` shows the **count** (London: "0").
  - `gallery-cta` text is exactly "Study the Italian Game →" and navigates.
  - Reduced motion gives `data-phase=done` at once.
  - **WebGL fallback:** launch a context where `getContext('webgl2')` and `getContext('webgl')` return null (via `addInitScript`) → `data-fallback="true"`, and the replies are visible.
  - Lazy route `loading`; a gallery chunk failure gives `load-error`.
  - Screenshot `test-results/gallery.png` after done + 1s real time.
- **Playwright config:** add `launchOptions: { args: ['--use-angle=swiftshader'] }` to the Chromium project.

## 7. Stages

- [x] **V1 Theme, fonts, transitions, header:** §4.1; the header at 64 for study and gallery (study header restyle without the dropdown yet). Tests: light theme study, fonts, view transition, focus ring. Gates: `npm test`, lint, build, colour grep, `npm run e2e` (landing tests may be red until V5; report them).
- [x] **V2 Study Explore:** §4.2 (3-column grid, TB tree, zoom, band dropdown, note title + badge, moves panel, material rows, mini-board last move). Tests: TB layout unit tests; study e2e updates; zoom; band menu.
- [x] **V3 Practice:** §4.3. Pure `session.ts` and the drill target come first (TDD), then the UI. Tests: practice e2e rewrite.
- [x] **V4 Gallery stage:** §4.4. `stageTimeline` first (TDD), then the port, wrapper, fallback and stats panel. Tests: the gallery e2e rewrite. Read `gallery.png`.
- [x] **V5 Landing:** §4.5. Tests: the landing e2e rewrite. Read `landing.png` and `landing-story.png`.
- [x] **V6 Verify:**
  - Run the full gates.
  - Compare screenshots side by side with the inventory's design renders (study, practice, gallery, landing) and list the visible differences.
  - Run the code-reviewer, then close out.

## 8. Review resolutions (authoritative; they override the sections above where they conflict)

1. **Existing e2e tests:**
   - The test-writer may update **any** existing test whose assertions depend on layout, text or testids this spec changes. That includes, among others, `loads`, `explore`, `opening name`, `toggle in Practice`, `board-first layout`, `fits one screen, Explore`, `24b`, the `switchBand` helper, and every test listed in §6.
   - The test-writer must keep each test's intent, never weaken it, and **list every changed test title and the reason** in its report.
   - **Band menu:** items exist only while the menu is open, use `aria-checked`, and tests open `band-menu` before clicking `band-<id>`.
2. **TB tree readability:**
   - The focus `fitView` uses `minZoom: 0.85, maxZoom: 1`, so cards render ≥ 82px wide. Wider rows overflow the panel and the user pans.
   - The `loads` check becomes: the root `tree-node` box height is ≥ 100px.
   - There's no sibling cap; all ≤ 5 children render.
3. **Drill target:** `startDrill(tree, band, targetLeafId)` throws unless `targetLeafId` is a key of `band.nodes` and that node has `children.length === 0`. `'root'` qualifies only for a root with no children.
4. **StrictMode and rng:** call `pickLine` (and every `rng()` use) **only in event handlers or timer callbacks**, never in state initializers, updaters or render.
   - Entering Practice (the mode click), changing band or opening while in Practice, Skip, and the auto-advance timer are the only places a line is picked.
5. **Layout ownership:** `ExplorePanel` and `PracticePanel` each render the page-body grid children (`section.study` plus `aside.moves-panel` for Explore; the board area plus `aside.practice-panel` for Practice). `App` sets the body grid class by mode.
   - **Every stage gate** is `npm test`, lint, build, the colour grep and `npm run e2e`, with **the expected-red list reported**: V2 → practice tests (until V3) and landing tests (until V5); V3 → landing; V4 → landing; V5 → none.
6. **Gallery files:**
   - Keep `src/gallery/timeline.ts`; `AnimatedBoard` imports `MOVE_MS` from it.
   - V4 deletes `GalleryStage.tsx`, its CSS and `branchLayout.ts` with its test (unused after V4).
   - The landing §01 doesn't reuse them (see 7).
7. **Landing §01 geometry:** the design's horizontal cards (inventory §2.2: 236×92 cards, fixed strokes) come from a new pure `src/landing/treeLayout.ts` (with tests: counts, no overlap, ordering, card positions per the inventory) rendered by `src/landing/BranchTree.tsx`.
   - Edges draw and cards pop on reveal.
8. **Stage contract:**
   - The stage **remounts only** on `${id}:${band}`; there's no `play` on prop change.
   - `phaseAt`: `'drop'` while `t < moveStarts[0]` (700ms), `'trunk'` until `branchesAt`, `'branches'` until `doneAt`, then `'done'`. With an empty trunk, `branchesAt = 700 + 250`.
   - `play()` starts synchronously at construction. Async work (`document.fonts.load`, piece images for card textures) only adds cards when ready, and every async continuation checks a `disposed` flag.
   - `preserveDrawingBuffer: false`. No 3D card click or hover interactions.
9. **V4 starts with a spike** (in the scratchpad, against the real app):
   - Confirm `page.clock` with `runFor` drives the rAF render loop and the phase timers. Screenshots use `clock.runFor(1000)` after `done`, not real-time waits.
   - Time one full G1-style run. If a single gallery test takes over 30s, reduce the shadow map to 1024 and record it.
   - Report the findings before writing the port.
10. **Card textures:** no `react-dom/server`.
    - `cards.ts` serializes react-chessboard's cburnett `defaultPieces` elements to SVG strings with a tiny local serializer (element type, props to attributes, children), giving each SVG explicit `width="90" height="90"`. It loads them as `Image`s from data URLs.
    - Canvas fonts use `'Inter Variable'` / `'Instrument Serif'`, after `document.fonts.load`.
11. **Hint ring test:** assert the computed `box-shadow` on the element react-chessboard applies `squareStyles` to, which is the inner child of `[data-square]`. The test-writer confirms the exact selector from `node_modules/react-chessboard`.
12. **Practice details:**
    - **Illegal moves:** any wrong attempt, legal or illegal, counts as **one** slip per expected move.
    - **Session reset:** a band, opening or mode change resets the session (entering Practice starts a fresh one).
    - **`leavesOf` order:** depth-first in `children` order.
    - **Root-only band:** `completeLine` with `rootChildId: null` leaves `roundDone` unchanged, and `roundSegments` is `[]`.
    - **Current segment:** the current line's segment is `'current'` even if it's already done (a retry).
    - **Line name:** the leaf's `opening.name`, or `config.name` if that's null.
    - **Notes after a line:** in the done state, a button `<button data-testid="practice-review">Review this line</button>` switches to Explore with `selectedNodeId = leafId` (expanding its ancestors), where the why-notes are.
13. **Tokens:**
    - `--shadow-sm: 0 1px 2px rgba(28,25,23,.06), 0 1px 1px rgba(28,25,23,.04)`
    - `--shadow-md: 0 8px 24px rgba(28,25,23,.08), 0 2px 6px rgba(28,25,23,.05)`
    - `--shadow-board: 0 12px 32px rgba(28,25,23,.12)`

    Every other inventory colour used gets a named token in `:root`. The executor lists the names in the decisions file.
14. **Fences:**
    - The band menu has no arrow-key navigation (click, Escape and outside click only).
    - The 3D cards have no click or hover.
    - `replay-branch` always renders and is disabled at the root.
15. **Evidence:**
    - The landing story test writes `test-results/landing-story.png` (`fullPage: true`).
    - The design renders for comparison are durable at `design/renders/*.png`, which is gitignored.
    - A new gallery e2e test cycles 10 opening switches (→ to the end and back) and then asserts exactly one `canvas` in the DOM, with no console message containing "Too many active WebGL contexts".
16. **Tests and thresholds:**
    - Tests are referred to by **title**.
    - The `material: Practice and the landing demo …` test is split: its Practice part is rewritten in V3, its landing part in V5.
    - Light-theme thresholds: backgrounds have alpha 1 and luminance > 0.85; text luminance is < 0.2.
17. **Session and timeline edge cases:**
    - `completeLine` **clears `current`** (sets it to `null`); the UI keeps the just-completed leaf separately to show its name and the review button.
    - `recordSlip` and `completeLine` are no-ops (they return the same state) when `current === null`.
    - A leaf already in `retry` isn't pushed again.
    - `stageTimeline(n, 0)` gives `doneAt = branchesAt`.
    - With an empty trunk, the phase is `'drop'` until `branchesAt`.
18. **V4 spike results** (2026-10-04, `scratchpad/stage-spike`):
    - **Clock:** `page.clock` drives both `setTimeout` and `requestAnimationFrame`.
    - **Absolute-time tweens (required):** every tween's start is `playStart + stageTimeline offset`, and tweens are evaluated in insertion order every frame. A single frame after any clock jump must then show the exact state. The design's chained `await wait()` drifts and breaks under `fastForward`.
    - **e2e recipe:** `clock.install({time:0})`, then `clock.pauseAt(0)`, then `goto`, then `clock.runFor(500)`. Walk the phases with `clock.fastForward(mark + 50 - elapsed)`. **After done, run `clock.runFor(1000)` before any screenshot.**
      - `runFor` across a whole sequence costs about 2.5s of wall time per 1s of fake time, so use `fastForward` for walking.
    - **Shadows:** `PCFShadowMap` (r186 removed `PCFSoftShadowMap`), keeping the 2048 map. Choose `shadow.radius` deliberately.
    - **`dispose()` order:**
      1. Cancel rAF, timers and tweens.
      2. Disconnect the observers and remove listeners.
      3. Dispose all geometries, materials and textures (shared piece caches and card `CanvasTexture`s included).
      4. `light.shadow.dispose()`.
      5. `renderer.dispose()`, then `renderer.forceContextLoss()`, then remove the canvas.
    - **Context-leak e2e:** cycle **20** opening switches (not 10), then assert one `canvas` and no "Too many active WebGL contexts" warning.
    - **Card textures:** cburnett SVGs serialized with explicit 90×90 load fine as data-URL images, with no taint.
19. **Landing `PracticeDemo` length:**
    - It plays the trunk plus the default band's first branch (opponent move and learner reply), i.e. to **4.c3** for the Italian, matching the design's end state. That's 7 plies, ≈ 6.7s. It does **not** play the full main line.
    - `layoutLandingTree(branches)` (API chosen by the test-writer) is laid out for the Italian default band only.
